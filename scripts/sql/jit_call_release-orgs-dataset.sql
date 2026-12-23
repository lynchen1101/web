select distinct btrim(organization_code) as organization_code
from themetis_data.jit_dun_demand_plan_qty_adj_detail
where organization_code is not null
  and btrim(organization_code) <> ''
  and btrim(figure_code) = 'JIT-DUN'
  and btrim(source_code) in ('DUN-WEEK', 'DUN-DAY')
order by 1