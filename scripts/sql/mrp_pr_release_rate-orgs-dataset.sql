-- PR 释放率：组织下拉候选
select distinct btrim(organization_code) as organization_code
from themetis_data.mrp_business_pr_release_rate
where organization_code is not null
  and btrim(organization_code) <> ''
order by 1