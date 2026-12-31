-- 物料计划准确率：组织下拉（当期次下 DISTINCT）
select distinct btrim(organization_code) as organization_code
from themetis_data.mrp_business_jit_ok_rate
where planning_period_code is not null
  and btrim(planning_period_code) <> ''
  and lower(btrim(planning_period_code)) = lower(btrim(cast(:planning_period_code as text)))
  and figure_code in ('DUN-DAY', 'DUN-TIME')
  and organization_code is not null
  and btrim(organization_code) <> ''
order by 1
