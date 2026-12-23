select distinct btrim(organization_code) as organization_code
from themetis_data.mrp_demand_plan_qty_adj_detail
where organization_code is not null
  and btrim(organization_code) <> ''
  and btrim(figure_code) = 'MRP_ADJ'
order by 1
