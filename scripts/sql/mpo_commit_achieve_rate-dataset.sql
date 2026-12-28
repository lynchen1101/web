-- 物料承诺达成率：周桶柱图 + head（SQL 聚合）
with params as (
  select
    cast(:start_date as date) as start_d,
    cast(:end_date as date) as end_d,
    nullif(btrim(cast(:organization_code as text)), '') as org_code,
    case
      when cast(:demo_seed_only as text) is not null
        and btrim(cast(:demo_seed_only as text)) = '1' then true
      else false
    end as demo_only
),
scoped as (
  select
    btrim(organization_code) as organization_code,
    btrim(material) as material,
    left(cast(bucket_from_date as text), 10) as bucket_day,
    coalesce(bucket_qty, 0)::numeric as bucket_qty,
    upper(btrim(coalesce(source_code, ''))) as source_code
  from themetis_data.mrp_business_delivery_complete_rate d
  cross join params p
  where upper(btrim(coalesce(figure_code, ''))) = 'DUN-WEEK'
    and bucket_from_date is not null
    and left(cast(bucket_from_date as text), 10)::date between p.start_d and p.end_d
    and (p.org_code is null or btrim(organization_code) = p.org_code)
    and (not p.demo_only or material like 'COMMIT-DEMO-%')
    and position('COMMIT-DEMO-TOP' in material) = 0
),
bucket_qty as (
  select
    organization_code,
    material,
    bucket_day,
    sum(case when source_code in ('RECEIVE', 'ARRIVED') then bucket_qty else 0 end) as actual_qty,
    sum(case when source_code in ('SYS_FIG_SUPPLIER_COMMIT_QTY', 'SUPPLIER_REPLY') then bucket_qty else 0 end) as supplier_qty,
    sum(case when source_code in ('SYS_FIG_MATERIAL_CALL_QTY', 'DUN-WEEK') then bucket_qty else 0 end) as call_qty
  from scoped
  group by organization_code, material, bucket_day
),
bucket_rates as (
  select
    bucket_day,
    actual_qty,
    least(supplier_qty, call_qty) as denom_qty
  from bucket_qty
  where least(supplier_qty, call_qty) > 0
),
day_agg as (
  select
    bucket_day,
    sum(actual_qty) as actual_sum,
    sum(denom_qty) as denom_sum,
    round(100.0 * sum(actual_qty) / nullif(sum(denom_qty), 0), 2) as rate_pct
  from bucket_rates
  group by bucket_day
),
day_chart as (
  select
    bucket_day,
    rate_pct,
    row_number() over (order by bucket_day) - 1 as sort_no
  from day_agg
),
kpi_vals as (
  select
    round(avg(rate_pct) filter (where rate_pct > 0), 2) as kpi_pct,
    count(*) filter (where rate_pct > 0)::int as nonzero_weeks
  from day_chart
)
select
  'bar_point' as grain,
  'week' as series_key,
  to_char(to_date(bucket_day, 'YYYY-MM-DD'), 'MM-DD') as bucket_key,
  sort_no::int,
  rate_pct::numeric as metric_num,
  null::numeric as metric_num2,
  bucket_day as metric_text,
  '{}'::text as attrs
from day_chart
union all
select
  'head',
  '',
  '',
  0,
  kpi_pct::numeric,
  nonzero_weeks::numeric,
  null::text,
  '{}'::text
from kpi_vals
order by grain, sort_no, bucket_key, series_key