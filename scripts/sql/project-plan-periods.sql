-- 项目计划一览表 · 期次
select distinct
  btrim(planning_period_code) as planning_period_code
from themetis_data.project_planning_summary_data
where workbench_code = 'PROJECT_PLANNING'
  and tenant_id = 100008
  and planning_period_code is not null
  and btrim(planning_period_code) <> ''
order by 1 desc
