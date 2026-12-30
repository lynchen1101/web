-- 运营一致性 · 本期/上期按 demand_type + 日期归集到 13W/15M（跨月拆 A/B）
-- 参数：planning_period_code 本期；last_planning_period_code 上期，空则只查本期
with params as (
  select
    btrim(cast(:planning_period_code as text)) as current_period,
    nullif(btrim(cast(:last_planning_period_code as text)), '') as last_period
),
period_starts as (
  select current_period as planning_period_code,
         to_date(substr(current_period, 3), 'YYYYMMDD') as period_start
  from params
  union all
  select last_period, to_date(substr(last_period, 3), 'YYYYMMDD')
  from params
  where last_period is not null
),
weeks as (
  select
    p.planning_period_code,
    gs as week_no,
    p.period_start + (gs - 1) * 7 as bucket_from,
    p.period_start + gs * 7 as bucket_to
  from period_starts p
  cross join generate_series(1, 13) gs
),
calendar as (
  select
    planning_period_code,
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
    planning_period_code,
    'W' || week_no || 'B',
    date_trunc('month', bucket_to - 1)::date,
    bucket_to
  from weeks
  where date_trunc('month', bucket_from) <> date_trunc('month', bucket_to - 1)
  union all
  select
    p.planning_period_code,
    'M' || gs,
    case
      when gs = 1 then p.period_start + 91
      else (date_trunc('month', p.period_start + 91) + ((gs - 1) || ' month')::interval)::date
    end,
    (date_trunc('month', p.period_start + 91) + (gs || ' month')::interval)::date
  from period_starts p
  cross join generate_series(1, 15) gs
)
select
  btrim(d.demand_type) as plan_type,
  btrim(d.planning_period_code) as planning_period_code,
  c.bucket_title,
  sum(coalesce(d.bucket_qty, 0)) as bucket_qty
from themetis_data.project_planning_data d
join calendar c
  on c.planning_period_code = btrim(d.planning_period_code)
 and d.bucket_date >= c.bucket_from
 and d.bucket_date < c.bucket_to
cross join params p
where d.tenant_id = 100008
  and d.planning_period_code in (p.current_period, p.last_period)
  and d.demand_type in ('本期S&OP', '主计划MPS', '毛需求', '上期S&OP', '净需求', 'MDS', '加工计划')
group by 1, 2, 3
order by 1, 2, 3
