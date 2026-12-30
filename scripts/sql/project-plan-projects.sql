-- 项目计划一览表 · 当期项目
select distinct
  btrim(coalesce(project_code, '')) as project_code
from themetis_data.project_planning_summary_data
where workbench_code = 'PROJECT_PLANNING'
  and tenant_id = 100008
  and planning_period_code = btrim(cast(:planning_period_code as text))
order by 1
