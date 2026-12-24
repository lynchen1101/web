-- 运营一致性 · 本期毛需求按物料 TOP5
-- 明细按日期归到同期 MASTER_DEMAND_SCHEDULE 的 W/M（含 A/B）后再按物料合计
with tgt as (
  select
    btrim(b.bucket_title) as bucket_title,
    b.bucket_from_date,
    b.bucket_to_date
  from themetis_md.md_workbench_period_bucket_details b
  where b.tenant_id = 100008
    and b.workbench_code = 'MASTER_DEMAND_SCHEDULE'
    and b.planning_period_code = btrim(cast(:planning_period_code as text))
    and coalesce(b.calc_field_flag, false) = false
    and (
      btrim(b.bucket_title) ~ '^W'
      or btrim(b.bucket_title) ~ '^M'
    )
),
src as (
  select
    btrim(d.material) as material,
    d.bucket_from_date,
    d.bucket_to_date,
    sum(coalesce(d.bucket_qty, 0)) as bucket_qty
  from themetis_data.scp_mrp_planning_details d
  where d.tenant_id = 100008
    and d.workbench_code = 'MASTER_REQUIREMENT_PLANNING'
    and d.figure_code = 'SYS_FIG_MRP_DEMAND_TOTAL'
    and d.planning_period_code = btrim(cast(:planning_period_code as text))
    and coalesce(d.aggregated_type, 'NONE') = 'NONE'
    and d.material is not null
    and btrim(d.material) <> ''
    and d.bucket_from_date is not null
    and d.bucket_to_date is not null
  group by 1, 2, 3
),
src_ready as (
  select count(*) as n from src
),
agg as (
  select
    s.material,
    sum(
      s.bucket_qty
      * (least(s.bucket_to_date, t.bucket_to_date) - greatest(s.bucket_from_date, t.bucket_from_date))
      / nullif(s.bucket_to_date - s.bucket_from_date, 0)
    ) as bucket_qty
  from src s
  join tgt t
    on s.bucket_from_date < t.bucket_to_date
   and s.bucket_to_date > t.bucket_from_date
  join src_ready r on r.n >= 0
  group by s.material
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
