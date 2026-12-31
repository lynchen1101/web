-- 期次及对应日期范围（联动顶栏开始/结束日期）
select
  max(planning_period_code) as planning_period_code,
  min(left(cast(bucket_from_date as text), 10)) as start_date,
  max(left(cast(bucket_from_date as text), 10)) as end_date
from themetis_data.mrp_business_jit_ok_rate
where planning_period_code is not null
  and btrim(planning_period_code) <> ''
  and figure_code in ('DUN-DAY', 'DUN-TIME')
group by lower(btrim(planning_period_code))
order by max(planning_period_code) desc
