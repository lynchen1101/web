-- 手工 PR：期次及 ctp_request_date 范围（联动顶栏开始/结束日期）
select
  max(planning_period_code) as planning_period_code,
  min(left(cast(ctp_request_date as text), 10)) as start_date,
  max(left(cast(ctp_request_date as text), 10)) as end_date
from themetis_data.mrp_suggest_pr_detail_t
where planning_period_code is not null
  and btrim(planning_period_code) <> ''
  and ctp_request_date is not null
group by lower(btrim(planning_period_code))
order by max(planning_period_code) desc