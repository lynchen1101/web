-- 运营一致性 · 本期毛需求按物料 TOP5，日期落入 13W/15M 展望期
with params as (
  select
    btrim(cast(:planning_period_code as text)) as current_period,
    to_date(substr(btrim(cast(:planning_period_code as text)), 3), 'YYYYMMDD') as period_start
),
horizon as (
  select
    period_start as bucket_from,
    (date_trunc('month', period_start + 91) + interval '15 month')::date as bucket_to
  from params
),
agg as (
  select
    btrim(d.material) as material,
    sum(coalesce(d.bucket_qty, 0)) as bucket_qty
  from themetis_data.project_planning_data d
  cross join params p
  cross join horizon h
  where d.tenant_id = 100008
    and d.planning_period_code = p.current_period
    and d.demand_type = '毛需求'
    and d.material is not null
    and btrim(d.material) <> ''
    and d.bucket_date >= h.bucket_from
    and d.bucket_date < h.bucket_to
  group by btrim(d.material)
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
