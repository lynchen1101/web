-- 物料计划准确率：在库内聚合 top / line_point / bar_h_point（与 mrpAccuracyBoardAdapter 口径一致）
with params as (
  select
    lower(btrim(cast(:planning_period_code as text))) as period_key,
    btrim(cast(:figure_code as text)) as figure,
    nullif(btrim(cast(:organization_code as text)), '') as org_code,
    cast(:start_date as date) as start_d,
    cast(:end_date as date) as end_d
),
raw as (
  select
    d.material_category_lv1,
    d.material_category_lv2,
    d.bucket_from_date,
    d.bucket_qty,
    d.source_code
  from themetis_data.mrp_business_jit_ok_rate d
  cross join params p
  where lower(btrim(d.planning_period_code)) = p.period_key
    and d.figure_code = p.figure
    and p.figure in ('DUN-DAY', 'DUN-TIME')
    and (
      p.org_code is null
      or btrim(d.organization_code) = p.org_code
    )
    and left(cast(d.bucket_from_date as text), 10)::date between p.start_d and p.end_d
),
split as (
  select
    r.material_category_lv1,
    r.material_category_lv2,
    r.bucket_from_date,
    case when btrim(r.source_code) = 'MRP_PLAN' then coalesce(r.bucket_qty, 0)::numeric else 0 end as plan_qty,
    case
      when btrim(r.source_code) = (select figure from params) then coalesce(r.bucket_qty, 0)::numeric
      else 0
    end as actual_qty
  from raw r
  cross join params p
  where btrim(r.source_code) in ('MRP_PLAN', p.figure)
),
lv1_rates as (
  select
    btrim(material_category_lv1) as cat,
    round(100.0 * sum(actual_qty) / nullif(sum(plan_qty), 0), 2) as rate_pct,
    sum(plan_qty) as plan_sum
  from split
  where btrim(coalesce(material_category_lv1, '')) <> ''
  group by btrim(material_category_lv1)
  having sum(plan_qty) > 0
),
top_rows as (
  select
    cat as cat_name,
    rate_pct,
    row_number() over (order by rate_pct desc) as sort_no
  from (
    select cat, rate_pct
    from lv1_rates
    order by rate_pct desc
    limit 4
  ) picked
),
trend_groups as (
  select
    bucket_from_date as bucket_key,
    round(100.0 * sum(actual_qty) / nullif(sum(plan_qty), 0), 2) as rate_pct,
    sum(plan_qty) as plan_sum,
    row_number() over (order by bucket_from_date) - 1 as sort_no
  from split
  where bucket_from_date is not null
  group by bucket_from_date
  having sum(plan_qty) > 0
),
lv2_rates as (
  select
    btrim(material_category_lv2) as cat,
    round(100.0 * sum(actual_qty) / nullif(sum(plan_qty), 0), 2) as rate_pct
  from split
  where btrim(coalesce(material_category_lv2, '')) <> ''
  group by btrim(material_category_lv2)
  having sum(plan_qty) > 0
),
fixed_bar as (
  select
    cat_name as bucket_key,
    rate_pct,
    sort_no
  from top_rows
),
rest_bar as (
  select
    cat as bucket_key,
    rate_pct,
    100 + row_number() over (order by rate_pct asc) as sort_no
  from lv2_rates
  where cat not in (select cat_name from top_rows)
),
bar_all as (
  select bucket_key, rate_pct, sort_no from fixed_bar
  union all
  select bucket_key, rate_pct, sort_no from rest_bar
),
bar_limited as (
  select *
  from (
    select
      bucket_key,
      rate_pct,
      sort_no,
      row_number() over (order by sort_no) as rn
    from bar_all
  ) x
  where rn <= 20
)
select
  'top' as grain,
  (select figure from params) as series_key,
  t.cat_name as bucket_key,
  t.sort_no::int as sort_no,
  t.rate_pct::numeric as metric_num,
  null::numeric as metric_num2,
  null::text as metric_text,
  '{}'::text as attrs
from top_rows t
union all
select
  'line_point',
  (select figure from params),
  cast(tg.bucket_key as text),
  tg.sort_no::int,
  tg.rate_pct::numeric,
  tg.plan_sum::numeric,
  null::text,
  '{}'::text
from trend_groups tg
union all
select
  'bar_h_point',
  (select figure from params),
  bl.bucket_key,
  (bl.rn - 1)::int,
  bl.rate_pct::numeric,
  null::numeric,
  null::text,
  '{}'::text
from bar_limited bl
order by grain, sort_no, bucket_key, series_key
