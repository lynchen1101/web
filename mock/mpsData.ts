const PERIODS = ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07']

const LINES = [
  { name: '手持1组', color: '#1a3d7f' },
  { name: '消费', color: '#d97706' },
  { name: '行业', color: '#4b6cb7' },
  { name: '农机', color: '#b7791f' },
  { name: '手持2组', color: '#2e7d6b' },
  { name: '新形态', color: '#5b7c99' },
]

const PROJECTS = [
  { code: 'P-1008', line: '手持1组', planner: '陈一' },
  { code: 'P-2041', line: '消费', planner: '李明' },
  { code: 'P-3310', line: '行业', planner: '王芳' },
  { code: 'P-1186', line: '农机', planner: '赵磊' },
  { code: 'P-4522', line: '手持2组', planner: '周宁' },
  { code: 'P-2704', line: '新形态', planner: '孙悦' },
]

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

function periodLabel(date: string) {
  const [, month, day] = date.split('-')
  return `${date}（WK1 ${month}/${day}）`
}

function scaleOf(entity: string) {
  return entity === 'all' ? 1.65 : 1
}

function wave(seed: number, index: number, base: number, swing: number) {
  const n = Math.sin(seed * 0.7 + index * 1.3) * swing
  return Math.round((base + n) * 10) / 10
}

function kpi(key: string, label: string, value: string, hint: string, tone: string, extra: Record<string, string> = {}) {
  return { key, label, value, hint, tone, ...extra }
}

export function periodOptionRows() {
  const rows: { scope: string; periodDate: string; periodLabel: string }[] = []
  for (const date of PERIODS) {
    const label = periodLabel(date)
    for (const scope of ['analysis', 'effectiveness', 'trend']) {
      rows.push({ scope, periodDate: date, periodLabel: label })
    }
  }
  return rows
}

export function effectivenessPayload(entity: string, period: string) {
  const scale = scaleOf(entity)
  const weekLabels = ['W1', 'W2', 'W3', 'W4']
  const materials = MATERIALS.map(([code, desc], index) => {
    const project = PROJECTS[index % PROJECTS.length]
    const main = [0, 1, 2, 3].map((week) => Math.round((2200 - index * 60 - week * 80) * scale))
    const proc = main.map((value) => Math.round(value * 0.86))
    return {
      id: index + 1,
      code,
      desc,
      project: project.code,
      planner: project.planner,
      planQty: main.reduce((sum, value) => sum + value, 0),
      grade: 'ABCDE'[index % 5],
      validity: Math.round((92 - index * 3) * 10) / 10,
      main,
      proc,
      cumulative: main.map((_, week) => main.slice(0, week + 1).reduce((sum, value) => sum + value, 0)),
      qtyDiff: Math.round((4 - index * 1.1) * 10) / 10,
      deviation: index % 3 === 0 ? '节奏前移' : index % 3 === 1 ? '数量偏差' : '基本一致',
      deviationColor: index % 3 === 0 ? 'amber' : index % 3 === 1 ? 'red' : 'green',
      wip: Math.round((800 - index * 30) * scale),
      adjust: index % 2,
      factory: index % 2 === 0 ? '深圳工厂' : '东莞工厂',
      hasVolume: index % 5 !== 4,
    }
  })
  const projects = PROJECTS.map((project, index) => ({
    code: project.code,
    materialCount: materials.filter((row) => row.project === project.code).length,
    validity: 90 - index * 4,
    qtyDiff: 6 - index,
    qtyDiffAmount: Math.round((12000 - index * 1500) * scale),
    mainTotal: Math.round((42000 - index * 3000) * scale),
    procTotal: Math.round((36000 - index * 2600) * scale),
    rhythmShift: 8 + index,
    deviationType: index % 2 === 0 ? '节奏前移' : '数量偏差',
    mainBars: [0, 1, 2, 3].map((week) => Math.round((12000 - index * 600 - week * 800) * scale)),
    procBars: [0, 1, 2, 3].map((week) => Math.round((10000 - index * 500 - week * 700) * scale)),
  }))
  const projectMaterials: Record<string, typeof materials> = {}
  for (const project of projects) {
    projectMaterials[project.code] = materials.filter((row) => row.project === project.code)
  }
  return {
    id: 5,
    entity,
    periodDate: period,
    periodLabel: periodLabel(period),
    updatedAt: '2026-12-16 09:40:00',
    meta: {
      period: periodLabel(period),
      window: '四周',
      materials: materials.length,
      projects: projects.length,
      planners: 6,
      source: 'mock',
      generatedAt: '2026-12-16 09:40:00',
    },
    kpi: [
      kpi('valid', '计划有效性', '86.2%', '数量与节奏综合', 'primary', { delta: '+1.1pt', deltaTone: 'good' }),
      kpi('qty', '数量偏差', '4.8%', '主计划 vs 加工', 'up'),
      kpi('rhythm', '节奏偏移', '11.4%', '周间错位', 'down'),
      kpi('cover', '覆盖物料', String(materials.length), '本期有量', 'primary'),
    ],
    weeklyCompare: {
      weekLabels,
      weekSubs: ['12/07', '12/14', '12/21', '12/28'],
      mainBars: [82000, 76000, 69000, 54000].map((value) => Math.round(value * scale)),
      procBars: [70000, 68000, 64000, 51000].map((value) => Math.round(value * scale)),
      mainCum: [82000, 158000, 227000, 281000].map((value) => Math.round(value * scale)),
      procCum: [70000, 138000, 202000, 253000].map((value) => Math.round(value * scale)),
    },
    effectivenessDistribution: [
      { label: 'A 优秀', count: 28, grade: 'A', color: '#1e7a4c' },
      { label: 'B 良好', count: 36, grade: 'B', color: '#2563eb' },
      { label: 'C 一般', count: 22, grade: 'C', color: '#b7791f' },
      { label: 'D 偏差', count: 12, grade: 'D', color: '#c2410c' },
      { label: 'E 失效', count: 6, grade: 'E', color: '#c0392b' },
    ],
    deviationTypes: [
      { label: '基本一致', value: 46, color: '#1e7a4c' },
      { label: '节奏前移', value: 24, color: '#d97706' },
      { label: '节奏后移', value: 14, color: '#2563eb' },
      { label: '数量偏高', value: 11, color: '#c2410c' },
      { label: '数量偏低', value: 9, color: '#b9262e' },
    ],
    projects,
    projectMaterials,
    materialRows: materials,
  }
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
