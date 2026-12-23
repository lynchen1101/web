-- LV1 · 按期次汇总（折线）；release_rate 与 sort 在 SQL 完成
with base as (
  select
    btrim(planning_period_code) as planning_period_code,
    btrim(material) as material,
    case
      when coalesce(org_bucket_qty, 0) = coalesce(adj_bucket_qty, 0) then 1
      else 0
    end as bucket_direct
  from themetis_data.mrp_demand_plan_qty_adj_detail
  where planning_period_code is not null
    and btrim(planning_period_code) <> ''
    and material is not null
    and btrim(material) <> ''
    and btrim(coalesce(figure_code, '')) = 'MRP_ADJ'
    and substring(lower(btrim(planning_period_code)) from '([0-9]{8})$') is not null
    and to_date(substring(lower(btrim(planning_period_code)) from '([0-9]{8})$'), 'YYYYMMDD')
      between cast(:start_date as date) and cast(:end_date as date)
    and (
      cast(:organization_code as text) is null
      or btrim(cast(:organization_code as text)) = ''
      or btrim(organization_code) = btrim(cast(:organization_code as text))
    )
),
mat as (
  select
    planning_period_code,
    material,
    case when min(bucket_direct) = 1 then 1 else 0 end as is_direct
  from base
  group by planning_period_code, material
),
agg as (
  select
    planning_period_code as period_code,
    count(*)::bigint as total_cnt,
    sum(is_direct)::bigint as direct_cnt
  from mat
  group by planning_period_code
)
select
  period_code,
  total_cnt,
  direct_cnt,
  round(100.0 * direct_cnt / nullif(total_cnt, 0), 2) as release_rate,
  to_date(substring(lower(btrim(period_code)) from '([0-9]{8})$'), 'YYYYMMDD') as period_date
from agg
order by period_date asc