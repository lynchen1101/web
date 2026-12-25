select distinct btrim(organization_code) as organization_code
from themetis_data.mrp_suggest_pr_detail_t
where organization_code is not null
  and btrim(organization_code) <> ''
  and (
    nullif(btrim(cast(:planning_period_code as text)), '') is null
    or lower(btrim(planning_period_code)) = lower(nullif(btrim(cast(:planning_period_code as text)), ''))
  )
order by 1