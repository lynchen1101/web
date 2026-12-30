-- 项目计划一览表 · 单项目明细
select
  btrim(coalesce(project_code, '')) as project_code,
  planning_type,
  demand_object,
  bk_qty_001, bk_qty_002, bk_qty_003, bk_qty_004, bk_qty_005, bk_qty_006, bk_qty_007, bk_qty_008,
  bk_qty_009, bk_qty_010, bk_qty_011, bk_qty_012, bk_qty_013, bk_qty_014, bk_qty_015, bk_qty_016
from themetis_data.project_planning_summary_data
where workbench_code = 'PROJECT_PLANNING'
  and tenant_id = 100008
  and planning_period_code = btrim(cast(:planning_period_code as text))
  and (
    (
      cast(:project_code as text) = '__empty__'
      and (project_code is null or btrim(project_code) = '')
    )
    or btrim(coalesce(project_code, '')) = btrim(cast(:project_code as text))
  )
order by
  planning_type_sort nulls last,
  demand_type,
  planning_type,
  demand_type_sort nulls last,
  demand_object_sort nulls last
