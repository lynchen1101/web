-- LV3 · 当前期次按组织·一级品类；参数 planning_period_code 必填
with base as (
  select
    btrim(planning_period_code) as planning_period_code,
    btrim(material) as material,
    coalesce(nullif(btrim(organization_code), ''), '未指定组织') as organization_code,
    coalesce(nullif(btrim(material_category_lv1), ''), '未分类') as category_name,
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
    and btrim(planning_period_code) = btrim(cast(:planning_period_code as text))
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
    max(organization_code) as organization_code,
    max(category_name) as category_name,
    case when min(bucket_direct) = 1 then 1 else 0 end as is_direct
  from base
  group by planning_period_code, material
),
agg as (
  select
    organization_code || '·' || category_name as dim_key,
    organization_code || '·' || category_name as dim_label,
    count(*)::bigint as total_cnt,
    sum(is_direct)::bigint as direct_cnt
  from mat
  group by organization_code, category_name
)
select
  dim_key,
  dim_label,
  total_cnt,
  direct_cnt,
  round(100.0 * direct_cnt / nullif(total_cnt, 0), 2) as release_rate
from agg
order by release_rate asc nulls last, dim_label asc