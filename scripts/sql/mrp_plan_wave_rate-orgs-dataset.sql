select distinct btrim(organization_code) as organization_code
from themetis_data.mrp_business_kpi_wave_rate
where organization_code is not null
  and btrim(organization_code) <> ''
  and coalesce(nullif(btrim(figure_code), ''), 'MTL_WAVE') = 'MTL_WAVE'
order by 1