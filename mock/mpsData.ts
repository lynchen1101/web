const MATERIALS = [
  ['MAT-10021', '主控板 PCBA', 'A1'],
  ['MAT-10088', '显示模组 5.5寸', 'B2'],
  ['MAT-10142', '电池包 5000mAh', 'A3'],
  ['MAT-10207', '结构壳体', 'C1'],
  ['MAT-10315', '摄像头模组', 'B1'],
  ['MAT-10402', '天线组件', 'A2'],
  ['MAT-10566', '电源适配器', 'D1'],
  ['MAT-10630', '按键板', 'C2'],
  ['MAT-10711', '扬声器', 'B3'],
  ['MAT-10854', '包装彩盒', 'E1'],
  ['MAT-10902', '线束', 'A4'],
  ['MAT-11047', '散热片', 'C3'],
] as const

const PROJECTS = [
  { code: 'P-1008', line: '手持1组', planner: '陈一' },
  { code: 'P-2041', line: '消费', planner: '李明' },
  { code: 'P-3310', line: '行业', planner: '王芳' },
  { code: 'P-1186', line: '农机', planner: '赵磊' },
  { code: 'P-4522', line: '手持2组', planner: '周宁' },
  { code: 'P-2704', line: '新形态', planner: '孙悦' },
]

function scaleOf(entity: string) {
  return entity === 'all' ? 1.65 : 1
}



export function volatilityDetailRows(entity: string, period: string) {
  const scale = scaleOf(entity)
  const rows: Record<string, unknown>[] = []
  MATERIALS.forEach(([code], index) => {
    const project = PROJECTS[index % PROJECTS.length]
    const current = [0, 1, 2, 3].map((week) =>
      Math.round((1800 - index * 70 - week * 90) * scale),
    )
    const previous =
      index === MATERIALS.length - 1
        ? [0, 0, 0, 0]
        : current.map((value, week) => Math.round(value * (0.82 + week * 0.03)))
    ;(
      [
        ['CURRENT', current],
        ['PREVIOUS', previous],
      ] as const
    ).forEach(([figure, qty]) => {
      rows.push({
        id: `${index + 1}-${figure}`,
        workbench_code: 'MASTER_PRODUCTION_SCHEDULE',
        planning_period_code: `W-${period.replace(/-/g, '')}`,
        period_start_date: period,
        figure_code: figure,
        material_scope_type: entity === 'all' ? 'ALL' : 'CP',
        material: code,
        supply_unit_code: `SU-${(index % 3) + 1}`,
        supply_center_code: '1000',
        product_line: project.line,
        project_code: project.code,
        planner_code: `P${(index % 6) + 1}`,
        planner_name: project.planner,
        bk_qty_001: qty[0],
        bk_qty_002: qty[1],
        bk_qty_003: qty[2],
        bk_qty_004: qty[3],
        bk_qty_005: qty.reduce((sum, value) => sum + value, 0),
        reason:
          index === 0 ? '需求变更-大货SKU调整' : index === 1 ? '执行异常-生产落产' : null,
        remarks: index === 1 ? '示例备注：落产已反馈产线' : null,
        last_update_date: '2026-12-16 09:40:00',
      })
    })
  })
  return rows
}
