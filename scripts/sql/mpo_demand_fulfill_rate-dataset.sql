-- 物料需求满足率：L3 柱图 + head（参数 month_key = 2026-10|11|12）
-- RECEIVE ← mrp_material_receive_detail_t（figure_code/source_code = RECEIVE）
-- MRP_ADJ ← mrp_demand_plan_qty_adj_detail（figure_code/source_code = MRP_ADJ）
with params as (
  select
    coalesce(nullif(btrim(cast(:month_key as text)), ''), '2026-12') as month_key,
    nullif(btrim(cast(:organization_code as text)), '') as org_code,
    case
      when cast(:demo_seed_only as text) is not null
        and btrim(cast(:demo_seed_only as text)) = '1' then true
      else false
    end as demo_only
),
window_def as (
  select *
  from (
    values
      ('2026-10'::text, '2026-09-28'::date, '2026-10-26'::date),
      ('2026-11', '2026-11-02', '2026-11-23'),
      ('2026-12', '2026-11-30', '2026-12-28')
  ) w(month_key, win_start, win_end)
),
picked_window as (
  select w.*
  from window_def w
  cross join params p
  where w.month_key = p.month_key
),
recv as (
  select
    null::text as planning_period_code,
    btrim(organization_code) as organization_code,
    btrim(material) as material,
    btrim(coalesce(material_category_lv3, material_category_lv2, material_category_lv1, '')) as l3,
    left(cast(coalesce(week_start_date, transaction_date) as text), 10)::date as week_day,
    coalesce(bucket_qty, 0)::numeric as qty,
    'RECEIVE'::text as source_code,
    null::date as period_start
  from themetis_data.mrp_material_receive_detail_t d
  cross join params p
  cross join picked_window w
  where material is not null
    and btrim(material) <> ''
    and upper(btrim(coalesce(figure_code, ''))) = 'RECEIVE'
    and upper(btrim(coalesce(source_code, ''))) = 'RECEIVE'
    and left(cast(coalesce(week_start_date, transaction_date) as text), 10)::date between w.win_start and w.win_end
    and (p.org_code is null or btrim(organization_code) = p.org_code)
    and (not p.demo_only or material like 'FUL-DEMO-%')
),
adj as (
  select
    btrim(planning_period_code) as planning_period_code,
    btrim(organization_code) as organization_code,
    btrim(material) as material,
    btrim(coalesce(material_category_lv3, material_category_lv2, material_category_lv1, '')) as l3,
    left(cast(coalesce(week_start, bucket_from_date) as text), 10)::date as week_day,
    coalesce(org_bucket_qty, 0)::numeric as qty,
    'MRP_ADJ'::text as source_code,
    to_date(substring(lower(btrim(planning_period_code)) from '([0-9]{8})$'), 'YYYYMMDD') as period_start
  from themetis_data.mrp_demand_plan_qty_adj_detail d
  cross join params p
  cross join picked_window w
  where planning_period_code is not null
    and btrim(planning_period_code) <> ''
    and material is not null
    and btrim(material) <> ''
    and upper(btrim(coalesce(figure_code, ''))) = 'MRP_ADJ'
    and upper(btrim(coalesce(source_code, ''))) = 'MRP_ADJ'
    and left(cast(coalesce(week_start, bucket_from_date) as text), 10)::date between w.win_start and w.win_end
    and (p.org_code is null or btrim(organization_code) = p.org_code)
    and (not p.demo_only or material like 'FUL-DEMO-%')
),
raw as (
  select * from recv
  union all
  select * from adj
),
scoped as (
  select * from raw where week_day is not null
),
periods as (
  select
    planning_period_code,
    min(period_start) as period_start,
    row_number() over (order by min(period_start)) as ord
  from scoped
  where period_start is not null
    and period_start between (select win_start from picked_window) and (select win_end from picked_window)
  group by planning_period_code
),
period_bounds as (
  select
    (select planning_period_code from periods where ord = 1) as first_period,
    (select planning_period_code from periods order by ord desc limit 1) as last_period,
    (select period_start from periods where ord = 1) as first_start,
    (select period_start from periods order by ord desc limit 1) as last_start
),
mat_l3 as (
  select
    organization_code,
    material,
    max(nullif(l3, '')) as l3
  from scoped
  group by organization_code, material
),
denom as (
  select
    s.organization_code,
    s.material,
    coalesce(
      sum(s.qty) filter (
        where s.source_code = 'RECEIVE'
          and pb.first_start is not null
          and s.week_day >= w.win_start
          and s.week_day < pb.first_start
      ),
      0
    ) + coalesce(
      sum(s.qty) filter (
        where s.source_code = 'MRP_ADJ'
          and pb.first_start is not null
          and s.week_day >= pb.first_start
          and s.week_day <= w.win_end
      ),
      0
    ) as denom_qty
  from scoped s
  cross join picked_window w
  cross join period_bounds pb
  group by s.organization_code, s.material
),
numer as (
  select
    s.organization_code,
    s.material,
    sum(s.qty) as numer_qty
  from scoped s
  cross join period_bounds pb
  where s.source_code = 'RECEIVE'
    and pb.last_start is not null
    and s.week_day >= pb.last_start
    and s.week_day < (pb.last_start + 7)
  group by s.organization_code, s.material
),
mat_rates as (
  select
    ml.l3,
    d.denom_qty,
    coalesce(n.numer_qty, 0) as numer_qty,
    round(least(100.0, 100.0 * coalesce(n.numer_qty, 0) / nullif(d.denom_qty, 0)), 2) as rate_pct
  from denom d
  join mat_l3 ml on ml.organization_code = d.organization_code and ml.material = d.material
  left join numer n on n.organization_code = d.organization_code and n.material = d.material
  cross join period_bounds pb
  where d.denom_qty >= 5000
    and pb.first_period is not null
    and pb.last_period is not null
),
material_ok as (
  select
    coalesce(nullif(l3, ''), '未分类') as l3,
    rate_pct
  from mat_rates
),
l3_agg as (
  select
    l3 as cat_name,
    count(*)::int as mat_cnt,
    round(avg(rate_pct), 2) as rate_pct
  from material_ok
  group by l3
),
fixed_order as (
  select *
  from (
    values
      ('结构件'::text, 0),
      ('镜头模组', 1),
      ('PCB', 2),
      ('一级料（电脑）', 3)
  ) f(name, ord)
),
fixed_rows as (
  select
    a.cat_name,
    a.mat_cnt,
    a.rate_pct,
    row_number() over (order by f.ord) - 1 as sort_no
  from l3_agg a
  join fixed_order f on f.name = a.cat_name
),
rest_rows as (
  select
    a.cat_name,
    a.mat_cnt,
    a.rate_pct,
    row_number() over (order by a.rate_pct, a.cat_name)
      + (select count(*) from fixed_rows) - 1 as sort_no
  from l3_agg a
  where not exists (select 1 from fixed_order f where f.name = a.cat_name)
),
ordered_l3 as (
  select cat_name, mat_cnt, rate_pct, sort_no from fixed_rows
  union all
  select cat_name, mat_cnt, rate_pct, sort_no from rest_rows
),
stats as (
  select
    round(avg(rate_pct), 2) as kpi_pct,
    percentile_cont(0.5) within group (order by rate_pct) as median_pct,
    count(*)::int as mat_total
  from material_ok
)
select
  'table_row' as grain,
  cat_name as series_key,
  '' as bucket_key,
  sort_no::int as sort_no,
  rate_pct::numeric as metric_num,
  mat_cnt::numeric as metric_num2,
  null::text as metric_text,
  '{}'::text as attrs
from ordered_l3
union all
select
  'head' as grain,
  '' as series_key,
  (select month_key from params) as bucket_key,
  0 as sort_no,
  s.kpi_pct::numeric as metric_num,
  s.mat_total::numeric as metric_num2,
  round(s.median_pct::numeric, 2)::text as metric_text,
  json_build_object(
    'period_hint',
    coalesce(
      (select '首期 ' || pb.first_period || ' / 末期 ' || pb.last_period from period_bounds pb),
      ''
    ),
    'win_start', (select win_start::text from picked_window),
    'win_end', (select win_end::text from picked_window)
  )::text as attrs
from stats s
where s.mat_total > 0
order by grain desc, sort_no, series_key
