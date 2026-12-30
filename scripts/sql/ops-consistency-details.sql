-- 运营一致性 · 明细按 material + supply_unit_code 汇总后分页
-- 参数：planning_period_code、demand_type（S&OP 时同时返回上/本期维度）、page、page_size
with params as (
  select
    btrim(cast(:planning_period_code as text)) as current_period,
    btrim(cast(:demand_type as text)) as demand_type,
    greatest(coalesce(nullif(btrim(cast(:page as text)), '')::int, 1), 1) as page_no,
    case
      when coalesce(nullif(btrim(cast(:page_size as text)), '')::int, 10) in (10, 50, 100, 200)
        then coalesce(nullif(btrim(cast(:page_size as text)), '')::int, 10)
      else 10
    end as page_size,
    to_date(substr(btrim(cast(:planning_period_code as text)), 3), 'YYYYMMDD') as period_start
),
weeks as (
  select
    gs as week_no,
    p.period_start + (gs - 1) * 7 as bucket_from,
    p.period_start + gs * 7 as bucket_to
  from params p
  cross join generate_series(1, 13) gs
),
calendar as (
  select
    case
      when date_trunc('month', bucket_from) <> date_trunc('month', bucket_to - 1)
        then 'W' || week_no || 'A'
      else 'W' || week_no
    end as bucket_title,
    bucket_from,
    case
      when date_trunc('month', bucket_from) <> date_trunc('month', bucket_to - 1)
        then date_trunc('month', bucket_to - 1)::date
      else bucket_to
    end as bucket_to
  from weeks
  union all
  select
    'W' || week_no || 'B',
    date_trunc('month', bucket_to - 1)::date,
    bucket_to
  from weeks
  where date_trunc('month', bucket_from) <> date_trunc('month', bucket_to - 1)
  union all
  select
    'M' || gs,
    case
      when gs = 1 then p.period_start + 91
      else (date_trunc('month', p.period_start + 91) + ((gs - 1) || ' month')::interval)::date
    end,
    (date_trunc('month', p.period_start + 91) + (gs || ' month')::interval)::date
  from params p
  cross join generate_series(1, 15) gs
),
rolled as (
  select
    btrim(d.material) as material,
    btrim(d.supply_unit_code) as supply_unit_code,
    case
      when p.demand_type = 'S&OP' then
        case btrim(d.demand_type)
          when '本期S&OP' then '本期'
          when '上期S&OP' then '上期'
        end
    end as period_dimension,
    c.bucket_title,
    sum(coalesce(d.bucket_qty, 0)) as bucket_qty
  from themetis_data.project_planning_data d
  join calendar c
    on d.bucket_date >= c.bucket_from
   and d.bucket_date < c.bucket_to
  cross join params p
  where d.tenant_id = 100008
    and d.planning_period_code = p.current_period
    and (
      (p.demand_type = 'S&OP' and btrim(d.demand_type) in ('上期S&OP', '本期S&OP'))
      or (p.demand_type <> 'S&OP' and btrim(d.demand_type) = p.demand_type)
    )
    and d.material is not null
    and btrim(d.material) <> ''
  group by 1, 2, 3, 4
),
keys as (
  select
    material,
    supply_unit_code,
    sum(bucket_qty) as total_qty
  from rolled
  group by 1, 2
),
paged as (
  select k.material, k.supply_unit_code, k.total_qty
  from keys k
  cross join params p
  order by k.total_qty desc, k.material, k.supply_unit_code
  limit (select page_size from params)
  offset (select (page_no - 1) * page_size from params)
)
select
  g.material,
  g.supply_unit_code,
  r.period_dimension,
  r.bucket_title,
  r.bucket_qty,
  (select count(*) from keys) as total_count
from paged g
join rolled r
  on r.material = g.material
 and r.supply_unit_code = g.supply_unit_code
order by
  g.total_qty desc,
  g.material,
  g.supply_unit_code,
  case r.period_dimension when '本期' then 0 when '上期' then 1 else 2 end,
  r.bucket_title