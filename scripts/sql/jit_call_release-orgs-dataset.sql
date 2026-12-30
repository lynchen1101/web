select distinct organization_code
from themetis_data.jit_dun_demand_plan_qty_adj_detail
where organization_code is not null
  and organization_code <> ''
  and figure_code = 'JIT-DUN'
  and source_code in ('DUN-DAY', 'JIT')
order by 1
