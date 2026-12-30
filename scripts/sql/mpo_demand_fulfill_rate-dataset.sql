-- 物料需求满足率：自然月窗口 + L3 柱图 + head（参数 month_key = YYYY-MM）
-- 分母 = 当月 MRP_ADJ 合计；分子 = 当月 RECEIVE 合计
with params as (
  select
    coalesce(nullif(btrim(cast(:month_key as text)), ''), to_char(current_date, 'YYYY-MM')) as month_key,
    nullif(btrim(cast(:organization_code as text)), '') as org_code,
    case
      when cast(:demo_seed_only as text) is not null
        and btrim(cast(:demo_seed_only as text)) = '1' then true
      else false
    end as demo_only
),
picked_window as (
  select
    p.month_key,
    (p.month_key || '-01')::date as win_start,
    ((p.month_key || '-01')::date + interval '1 month' - interval '1 day')::date as win_end
  from params p
),
month_opts as (
  select to_char(d, 'YYYY-MM') as month_key
  from generate_series(
    date_trunc('month', current_date) - interval '2 month',
    date_trunc('month', current_date),
    interval '1 month'
  ) d
),
recv as (
  select
    btrim(organization_code) as organization_code,
    btrim(material) as material,
    btrim(coalesce(material_category_lv3, material_category_lv2, material_category_lv1, '')) as l3,
    coalesce(bucket_qty, 0)::numeric as qty
  from themetis_data.mrp_material_receive_detail_t d
  cross join params p
  cross join picked_window w
  where material is not null
    and btrim(material) <> ''
    and upper(btrim(coalesce(figure_code, ''))) = 'RECEIVE'
    and upper(btrim(coalesce(source_code, ''))) = 'RECEIVE'
    and coalesce(week_start_date, transaction_date) between w.win_start and w.win_end
    and (p.org_code is null or btrim(organization_code) = p.org_code)
    and (not p.demo_only or material like 'FUL-DEMO-%')
),
adj as (
  select
    btrim(organization_code) as organization_code,
    btrim(material) as material,
    btrim(coalesce(material_category_lv3, material_category_lv2, material_category_lv1, '')) as l3,
    coalesce(org_bucket_qty, 0)::numeric as qty
  from themetis_data.mrp_demand_plan_qty_adj_detail d
  cross join params p
  cross join picked_window w
  where material is not null
    and btrim(material) <> ''
    and upper(btrim(coalesce(figure_code, ''))) = 'MRP_ADJ'
    and upper(btrim(coalesce(source_code, ''))) = 'MRP_ADJ'
    and coalesce(week_start, bucket_from_date) between w.win_start and w.win_end
    and (p.org_code is null or btrim(organization_code) = p.org_code)
    and (not p.demo_only or material like 'FUL-DEMO-%')
),
mat_l3 as (
  select
    organization_code,
    material,
    max(nullif(l3, '')) as l3
  from (
    select organization_code, material, l3 from recv
    union all
    select organization_code, material, l3 from adj
  ) x
  group by organization_code, material
),
denom as (
  select organization_code, material, sum(qty) as denom_qty
  from adj
  group by organization_code, material
),
numer as (
  select organization_code, material, sum(qty) as numer_qty
  from recv
  group by organization_code, material
),
mat_rates as (
  select
    coalesce(nullif(ml.l3, ''), '未分类') as l3,
    d.denom_qty,
    coalesce(n.numer_qty, 0) as numer_qty,
    round(least(100.0, 100.0 * coalesce(n.numer_qty, 0) / nullif(d.denom_qty, 0)), 2) as rate_pct
  from denom d
  join mat_l3 ml on ml.organization_code = d.organization_code and ml.material = d.material
  left join numer n on n.organization_code = d.organization_code and n.material = d.material
  where d.denom_qty > 0
),
l3_agg as (
  select
    l3 as cat_name,
    count(*)::int as mat_cnt,
    round(avg(rate_pct), 2) as rate_pct
  from mat_rates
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
  from mat_rates
)
select
  'month' as grain,
  m.month_key as series_key,
  m.month_key as bucket_key,
  row_number() over (order by m.month_key) - 1 as sort_no,
  null::numeric as metric_num,
  0::numeric as metric_num2,
  null::text as metric_text,
  '{}'::text as attrs
from month_opts m
union all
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
    'win_start', (select win_start::text from picked_window),
    'win_end', (select win_end::text from picked_window)
  )::text as attrs
from stats s
where s.mat_total > 0
order by grain desc, sort_no, series_key
