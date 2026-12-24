-- 运营一致性 · 本期毛需求按物料 TOP5
with agg as (
  select
    btrim(material) as material,
    sum(coalesce(bucket_qty, 0)) as bucket_qty
  from themetis_data.scp_mrp_planning_details
  where tenant_id = 100008
    and workbench_code = 'MASTER_REQUIREMENT_PLANNING'
    and figure_code = 'SYS_FIG_MRP_DEMAND_TOTAL'
    and planning_period_code = btrim(cast(:planning_period_code as text))
    and coalesce(aggregated_type, 'NONE') = 'NONE'
    and material is not null
    and btrim(material) <> ''
    and (
      btrim(bucket_title) ~ '^W([1-9]|1[0-3])[A-Z]*$'
      or btrim(bucket_title) ~ '^M([1-9]|1[0-5])$'
    )
  group by btrim(material)
),
ranked as (
  select
    material,
    bucket_qty,
    row_number() over (order by bucket_qty desc, material) as rn
  from agg
)
select
  material,
  bucket_qty
from ranked
where rn <= 5
order by bucket_qty desc, material
