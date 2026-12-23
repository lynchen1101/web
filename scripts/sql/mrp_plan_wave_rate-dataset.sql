-- 物料计划波动率：LV1 期次折线 + LV2(BY业务大类) + head
-- 优化：week_start 直接范围过滤；料号×期次总量用 LATERAL 按料号聚合周桶（避免 detail_sums 全表重复扫描）
with params as (
  select
    cast(:start_date as date) as u_start,
    cast(:end_date as date) as u_end,
    nullif(btrim(cast(:organization_code as text)), '') as org_code
),
windows as (
  select *
  from (
    values
      ('2026-10'::text, '2026-09-28'::date, '2026-10-26'::date),
      ('2026-11', '2026-11-02', '2026-11-23'),
      ('2026-12', '2026-11-30', '2026-12-28')
  ) w(win_key, win_start, win_end)
),
active_windows as (
  select w.*
  from windows w
  cross join params p
  where w.win_end >= p.u_start
    and w.win_start <= p.u_end
),
fetch_span as (
  select
    coalesce(min(win_start), (select u_start from params)) as start_d,
    coalesce(max(win_end), (select u_end from params)) as end_d
  from active_windows
),
detail as (
  select
    btrim(planning_period_code) as planning_period_code,
    coalesce(nullif(btrim(organization_code), ''), '__ALL__') as organization_code,
    btrim(material) as material,
    coalesce(nullif(btrim(material_category_lv1), ''), '未分类') as lv1,
    coalesce(nullif(btrim(material_category_lv2), ''), '未分类') as lv2,
    coalesce(nullif(btrim(material_category_lv3), ''), '未分类') as lv3,
    btrim(planner_code) as planner_code,
    d.week_start::date as week_start,
    coalesce(bucket_qty, 0)::numeric as bucket_qty,
    upper(btrim(source_code)) as source_code,
    to_date(substring(lower(btrim(planning_period_code)) from '([0-9]{8})$'), 'YYYYMMDD') as period_start
  from themetis_data.mrp_business_kpi_wave_rate d
  cross join fetch_span fs
  cross join params p
  where d.week_start between fs.start_d and fs.end_d
    and coalesce(nullif(btrim(figure_code), ''), 'MTL_WAVE') = 'MTL_WAVE'
    and (p.org_code is null or btrim(coalesce(organization_code, '')) = p.org_code)
    and btrim(material) <> ''
),
detail_sums as (
  select
    organization_code,
    material,
    week_start,
    source_code,
    sum(bucket_qty) as bucket_qty
  from detail
  group by organization_code, material, week_start, source_code
),
material_meta as (
  select distinct on (organization_code, material)
    material,
    organization_code,
    lv1,
    lv2,
    lv3,
    planner_code,
    (
      (not material like 'YC%' and upper(coalesce(planner_code, '')) like '%YC%')
      or (material like 'MC%' and lv1 = '委外' and coalesce(planner_code, '') = '')
    ) as excluded
  from detail
  order by organization_code, material
),
period_window as (
  select distinct
    d.planning_period_code,
    d.period_start,
    aw.win_key,
    aw.win_start,
    aw.win_end
  from detail d
  join active_windows aw on d.period_start between aw.win_start and aw.win_end
  where d.period_start is not null
),
period_rank as (
  select
    planning_period_code,
    period_start,
    win_key,
    row_number() over (partition by win_key order by period_start) as rn
  from period_window
),
mat_period_total as (
  select
    mm.material,
    mm.organization_code,
    mm.lv1,
    mm.lv2,
    mm.lv3,
    mm.excluded,
    pw.planning_period_code,
    pw.period_start,
    pw.win_key,
    totals.period_total
  from material_meta mm
  cross join period_window pw
  cross join lateral (
    select
      coalesce(
        sum(d.bucket_qty) filter (
          where d.source_code = 'RECEIVE'
            and d.week_start >= pw.win_start
            and d.week_start <= pw.period_start
        ),
        0
      ) + coalesce(
        sum(d.bucket_qty) filter (
          where d.source_code = 'MRP_ADJ'
            and d.week_start >= pw.period_start
            and d.week_start <= pw.win_end
        ),
        0
      ) as period_total
    from detail_sums d
    where d.material = mm.material
      and d.organization_code is not distinct from mm.organization_code
  ) totals
),
mat_vol as (
  select
    cur.material,
    cur.lv1,
    cur.lv2,
    cur.lv3,
    cur.planning_period_code,
    case
      when cur.excluded then null
      when prev.period_total is null or prev.period_total <= 0 then null
      when cur.period_total < 500 or prev.period_total < 500 then null
      else round(100.0 * abs(cur.period_total - prev.period_total) / prev.period_total, 4)
    end as vol_pct
  from mat_period_total cur
  join period_rank pr_c on pr_c.planning_period_code = cur.planning_period_code
  left join period_rank pr_p on pr_p.win_key = pr_c.win_key and pr_p.rn = pr_c.rn - 1
  left join mat_period_total prev
    on prev.material = cur.material
    and prev.organization_code is not distinct from cur.organization_code
    and prev.planning_period_code = pr_p.planning_period_code
),
lv3_avg as (
  select planning_period_code, lv1, lv2, lv3, avg(vol_pct) as avg_vol
  from mat_vol
  where vol_pct is not null
  group by planning_period_code, lv1, lv2, lv3
),
lv2_avg as (
  select planning_period_code, lv1, lv2, avg(avg_vol) as avg_vol
  from lv3_avg
  group by planning_period_code, lv1, lv2
),
lv1_line as (
  select planning_period_code, round(avg(avg_vol), 2) as rate_pct
  from lv2_avg
  group by planning_period_code
),
line_out as (
  select
    l.planning_period_code,
    l.rate_pct,
    pr.period_start,
    row_number() over (order by pr.period_start) - 1 as sort_no
  from lv1_line l
  join period_rank pr on pr.planning_period_code = l.planning_period_code
),
lv1_multi as (
  select planning_period_code, lv1 as series_key, round(avg(vol_pct), 2) as rate_pct
  from mat_vol
  where vol_pct is not null
  group by planning_period_code, lv1
),
multi_out as (
  select
    m.planning_period_code,
    m.series_key,
    m.rate_pct,
    pr.period_start,
    row_number() over (partition by m.series_key order by pr.period_start) - 1 as sort_no
  from lv1_multi m
  join period_rank pr on pr.planning_period_code = m.planning_period_code
),
kpi_row as (
  select round(avg(rate_pct), 2) as kpi_pct, count(*)::int as period_cnt
  from line_out
  where rate_pct is not null
)
select
  'line_point' as grain,
  'LV1' as series_key,
  planning_period_code as bucket_key,
  sort_no::int as sort_no,
  rate_pct::numeric as metric_num,
  null::numeric as metric_num2,
  period_start::text as metric_text,
  '{}'::text as attrs
from line_out
where rate_pct is not null
union all
select
  'multi_point' as grain,
  series_key,
  planning_period_code as bucket_key,
  sort_no::int as sort_no,
  rate_pct::numeric as metric_num,
  null::numeric as metric_num2,
  period_start::text as metric_text,
  '{}'::text as attrs
from multi_out
union all
select
  'head' as grain,
  '' as series_key,
  '' as bucket_key,
  0 as sort_no,
  kpi_pct::numeric as metric_num,
  period_cnt::numeric as metric_num2,
  (select planning_period_code from line_out order by period_start desc limit 1) as metric_text,
  json_build_object(
    'last_period_start',
    (select period_start::text from line_out order by period_start desc limit 1)
  )::text as attrs
from kpi_row
where exists (select 1 from line_out where rate_pct is not null)
order by grain, series_key, sort_no, bucket_key