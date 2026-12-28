-- 叫料直接释放率：按 jit_period_code（叫料期次）聚合，不使用 planning_period_code
-- 日期窗：jit_period_code 后缀日期 ∈ [start_date, end_date]
-- 料号级：同一 jit_period_code 下该料号任一分桶不等 → 非直接释放
-- 释放率 = direct_cnt / total_cnt * 100（total_cnt = 去重料号数）
-- 过滤条件不包 btrim/lower，便于走 figure_code / source_code 条件；字段无首尾空格
with scoped as (
  select
    source_code,
    jit_period_code,
    organization_code,
    material,
    bucket_from_date,
    no_equal_mrp_total
  from themetis_data.jit_dun_demand_plan_qty_adj_detail
  where figure_code = 'JIT-DUN'
    and source_code in ('DUN-DAY', 'JIT')
    and jit_period_code is not null
    and jit_period_code <> ''
    and material is not null
    and material <> ''
    and substring(jit_period_code from '([0-9]{8})$') is not null
    and to_date(substring(jit_period_code from '([0-9]{8})$'), 'YYYYMMDD')
      between cast(:start_date as date) and cast(:end_date as date)
    and (
      cast(:organization_code as text) is null
      or cast(:organization_code as text) = ''
      or organization_code = cast(:organization_code as text)
    )
    and (
      cast(:source_code as text) is null
      or cast(:source_code as text) = ''
      or source_code = cast(:source_code as text)
    )
),
material_jit_period as (
  select
    source_code,
    jit_period_code,
    organization_code,
    material,
    case when max(coalesce(no_equal_mrp_total, 0)) > 0 then 1 else 0 end::bigint as no_equal_flag,
    min(bucket_from_date) as min_bucket,
    max(bucket_from_date) as max_bucket
  from scoped
  group by source_code, jit_period_code, organization_code, material
),
period_agg as (
  select
    'period'::text as grain,
    source_code,
    jit_period_code as bucket_key,
    jit_period_code,
    left(cast(min(min_bucket) as text), 10) as period_start_date,
    left(cast(max(max_bucket) as text), 10) as period_end_date,
    sum(case when no_equal_flag = 0 then 1 else 0 end)::bigint as direct_cnt,
    count(*)::bigint as total_cnt
  from material_jit_period
  group by source_code, jit_period_code
),
day_agg as (
  select
    'day'::text as grain,
    source_code,
    left(cast(bucket_from_date as text), 10) as bucket_key,
    jit_period_code,
    null::text as period_start_date,
    null::text as period_end_date,
    sum(case when bucket_unequal = 0 then 1 else 0 end)::bigint as direct_cnt,
    count(*)::bigint as total_cnt
  from (
    select
      source_code,
      jit_period_code,
      bucket_from_date,
      organization_code,
      material,
      max(coalesce(no_equal_mrp_total, 0)) as bucket_unequal
    from scoped
    where source_code = 'JIT'
      and bucket_from_date is not null
    group by source_code, jit_period_code, bucket_from_date, organization_code, material
  ) d
  group by source_code, jit_period_code, bucket_from_date
),
unioned as (
  select * from period_agg
  union all
  select * from day_agg
)
select
  grain,
  source_code,
  bucket_key,
  jit_period_code,
  period_start_date,
  period_end_date,
  direct_cnt,
  total_cnt,
  case
    when total_cnt > 0 then round(direct_cnt::numeric / total_cnt::numeric * 100, 2)
    else null
  end as release_rate_pct
from unioned
order by
  case source_code when 'DUN-DAY' then 0 when 'JIT' then 1 else 2 end,
  case grain when 'period' then 0 when 'day' then 1 else 2 end,
  jit_period_code,
  case when grain = 'day' then bucket_key else null end
