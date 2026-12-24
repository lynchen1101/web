-- 运营一致性 · 物料需求计划期次，降序；第一为本期
select distinct
  btrim(planning_period_code) as planning_period_code
from themetis_scp.scp_mrp_planning_item
where workbench_code = 'MASTER_REQUIREMENT_PLANNING'
  and tenant_id = 100008
  and planning_period_code is not null
  and btrim(planning_period_code) <> ''
order by 1 desc
