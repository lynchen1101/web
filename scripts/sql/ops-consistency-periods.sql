-- 运营一致性 · 项目计划期次，降序；第一为本期
select distinct
  btrim(planning_period_code) as planning_period_code
from themetis_data.project_planning_data
where tenant_id = 100008
  and planning_period_code is not null
  and btrim(planning_period_code) <> ''
  and demand_type in ('本期S&OP', '主计划MPS', '毛需求', '上期S&OP', '净需求', 'MDS', '加工计划')
order by 1 desc
