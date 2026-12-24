-- 叫料直接释放率：按 jit_period_code（叫料期次）聚合，不使用 planning_period_code
-- 日期窗：jit_period_code 后缀日期 ∈ [start_date, end_date]
-- 料号级：同一 jit_period_code 下该料号任一分桶不等 → 非直接释放
-- 释放率 = direct_cnt / total_cnt * 100（total_cnt = 去重料号数）
with scoped as (
  select
    btrim(source_code) as source_code,
    btrim(jit_period_code) as jit_period_code,
    left(cast(bucket_from_date as text), 10) as bucket_from_date,
    btrim(organization_code) as organization_code,
    btrim(material) as material,
    coalesce(equal_mrp_total, 0)::bigint as equal_mrp_total,
    coalesce(no_equal_mrp_total, 0)::bigint as no_equal_mrp_total
  from themetis_data.jit_dun_demand_plan_qty_adj_detail
  where btrim(figure_code) = 'JIT-DUN'
    and btrim(source_code) in ('DUN-WEEK', 'DUN-DAY')
    and jit_period_code is not null
    and btrim(jit_period_code) <> ''
    and substring(lower(btrim(jit_period_code)) from '([0-9]{8})$') is not null
    and to_date(substring(lower(btrim(jit_period_code)) from '([0-9]{8})$'), 'YYYYMMDD')
      between cast(:start_date as date) and cast(:end_date as date)
    and (
      cast(:organization_code as text) is null
      or btrim(cast(:organization_code as text)) = ''
      or btrim(organization_code) = btrim(cast(:organization_code as text))
    )
),
material_bucket as (
  select
    source_code,
    jit_period_code,
    organization_code,
    material,
    bucket_from_date,
    max(no_equal_mrp_total)::bigint as bucket_unequal
  from scoped
  where material is not null
    and btrim(material) <> ''
  group by source_code, jit_period_code, organization_code, material, bucket_from_date
),
material_jit_period as (
  select
    source_code,
    jit_period_code,
    organization_code,
    material,
    case when sum(bucket_unequal) > 0 then 1 else 0 end::bigint as no_equal_flag,
    min(bucket_from_date) filter (where bucket_from_date is not null and btrim(bucket_from_date) <> '') as min_bucket,
    max(bucket_from_date) filter (where bucket_from_date is not null and btrim(bucket_from_date) <> '') as max_bucket
  from material_bucket
  group by source_code, jit_period_code, organization_code, material
),
period_agg as (
  select
    'period' as grain,
    source_code,
    jit_period_code as bucket_key,
    jit_period_code,
    null::text as period_start_date,
    null::text as period_end_date,
    sum(case when no_equal_flag = 0 then 1 else 0 end)::bigint as direct_cnt,
    count(*)::bigint as total_cnt
  from material_jit_period
  group by source_code, jit_period_code
),
period_span as (
  select
    source_code,
    jit_period_code,
    min(min_bucket) as period_start_date,
    max(max_bucket) as period_end_date
  from material_jit_period
  where min_bucket is not null
  group by source_code, jit_period_code
),
period_enriched as (
  select
    p.grain,
    p.source_code,
    p.bucket_key,
    p.jit_period_code,
    s.period_start_date,
    s.period_end_date,
    p.direct_cnt,
    p.total_cnt
  from period_agg p
  left join period_span s
    on s.source_code = p.source_code
   and s.jit_period_code = p.jit_period_code
),
day_material as (
  select
    source_code,
    jit_period_code,
    bucket_from_date,
    organization_code,
    material,
    max(bucket_unequal)::bigint as bucket_unequal
  from material_bucket
  where source_code = 'DUN-DAY'
    and bucket_from_date is not null
    and btrim(bucket_from_date) <> ''
  group by source_code, jit_period_code, bucket_from_date, organization_code, material
),
day_agg as (
  select
    'day' as grain,
    source_code,
    bucket_from_date as bucket_key,
    jit_period_code,
    null::text as period_start_date,
    null::text as period_end_date,
    sum(case when bucket_unequal = 0 then 1 else 0 end)::bigint as direct_cnt,
    count(*)::bigint as total_cnt
  from day_material
  group by source_code, jit_period_code, bucket_from_date
),
unioned as (
  select * from period_enriched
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
  case source_code when 'DUN-WEEK' then 0 when 'DUN-DAY' then 1 else 2 end,
  case grain when 'period' then 0 when 'day' then 1 else 2 end,
  jit_period_code,
  case when grain = 'day' then bucket_key else null end