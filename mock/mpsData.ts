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

export function volatilityPayload(entity: string, period: string) {
  const scale = scaleOf(entity)
  const seed = PERIODS.indexOf(period) + 1 || 3
  const distribution = [
    ['<10%', 186], ['10-20%', 142], ['20-30%', 118], ['30-40%', 96],
    ['40-50%', 74], ['50-60%', 61], ['60-70%', 48], ['70-80%', 33],
    ['80-90%', 22], ['≥90%', 14],
  ].map(([label, count], index) => {
    const value = Math.round(Number(count) * scale * (1 + seed * 0.02) * (index % 2 === 0 ? 1 : 0.92))
    return { label, count: value, ratio: 0, color: '' }
  })
  const distributionTotal = distribution.reduce((sum, item) => sum + item.count, 0)
  for (const item of distribution) item.ratio = Math.round((item.count / distributionTotal) * 1000) / 10

  const productLines = LINES.map((line, index) => ({
    name: line.name,
    weightedVolatility: wave(seed, index, 18 + index * 3.2, 4),
    calcGap: Math.round(wave(seed, index, 1200 - index * 180, 400) * scale),
    calcVolRatio: wave(seed, index + 2, 6 - index * 1.4, 3),
    demand3w: Math.round((820000 - index * 110000) * scale),
    demandShare: Math.round((28 - index * 3.6) * 10) / 10,
    materialCount: Math.round((86 - index * 8) * (entity === 'all' ? 1.8 : 1)),
    contribution: wave(seed, index, 4.8 - index * 0.6, 0.8),
  }))

  const topGroups = ['手持1组', '消费'].map((line, groupIndex) => {
    const projects = PROJECTS.filter((item) => item.line === line).concat(PROJECTS.slice(groupIndex, groupIndex + 3)).slice(0, 3)
    return {
      productLine: line,
      enteredProjects: 8 + groupIndex,
      materialCount: 46 - groupIndex * 6,
      highVolCount: 12 - groupIndex,
      totalImpact: Math.round((3.6 - groupIndex * 0.4) * 100) / 100,
      allListed: false,
      top5Impact: Math.round((2.4 - groupIndex * 0.3) * 100) / 100,
      projects: projects.map((project, index) => ({
        id: groupIndex * 10 + index + 1,
        code: project.code,
        productLine: line,
        planner: project.planner,
        highVolMaterials: 6 - index,
        materialCount: 18 - index * 2,
        weeks: [0, 1, 2].map((week) => ({
          current: Math.round((4200 - index * 500 - week * 180) * scale),
          previous: Math.round((3900 - index * 420 - week * 120) * scale),
        })),
        currentTotal: Math.round((11800 - index * 900) * scale),
        previousTotal: Math.round((10400 - index * 700) * scale),
        weightedVolatility: wave(seed, index, 32 - index * 4, 3),
        impact: Math.round((1.2 - index * 0.25) * 100) / 100,
        calcVolRatio: wave(seed, index, 8 - index, 2),
        keyMaterial: MATERIALS[index][0],
        reason: index === 0 ? '需求变更-大货加减单' : '',
        reasonAuthor: index === 0 ? '陈一' : undefined,
        reasonAt: index === 0 ? '2026-12-15 18:20' : undefined,
      })),
    }
  })

  const detailRows = MATERIALS.map(([code, name, version], index) => {
    const project = PROJECTS[index % PROJECTS.length]
    const current = [0, 1, 2, 3].map((week) => Math.round((1800 - index * 70 - week * 90) * scale))
    const previous = current.map((value, week) => Math.round(value * (0.82 + week * 0.03)))
    return {
      id: index + 1,
      code,
      name,
      version,
      productLine: project.line,
      projectCode: project.code,
      planner: project.planner,
      current,
      previous,
      totalCurrent: current.reduce((sum, value) => sum + value, 0),
      totalPrevious: previous.reduce((sum, value) => sum + value, 0),
      volatility: wave(seed, index, 12 + (index % 5) * 8, 4),
      impact: Math.round((0.8 - index * 0.04) * 100) / 100,
      calcVolRatio: wave(seed, index, 5 - index * 0.4, 2),
      calcGap: Math.round((640 - index * 40) * scale),
      reason: index === 1 ? '执行异常-生产落产' : '',
      reasonAuthor: index === 1 ? '李明' : undefined,
      reasonAt: index === 1 ? '2026-12-14 11:05' : undefined,
      note: index === 1 ? '示例备注：落产已反馈产线' : '',
      highVol: index % 4 === 0,
    }
  })

  return {
    id: 1,
    entity,
    periodDate: period,
    periodLabel: periodLabel(period),
    updatedAt: '2026-12-16 09:40:00',
    dataSource: 'mock',
    generatedAt: '2026-12-16 09:40:00',
    kpi: [
      kpi('vol', '加权波动率', `${(18.6 * (entity === 'all' ? 1.12 : 1)).toFixed(1)}%`, '相对上期', 'up', { delta: '+1.4pt', deltaTone: 'up', tag: 'CP' }),
      kpi('demand', '3周需求量', `${Math.round(186.4 * scale)}万`, '有需求物料', 'primary'),
      kpi('high', '高波动物料', String(Math.round(86 * scale)), '波动率 ≥ 50%', 'down', { delta: '-6', deltaTone: 'good' }),
      kpi('impact', '整体影响', '3.8 pt', '对计划偏差贡献', 'primary'),
    ],
    distributionTotal,
    distribution,
    productLines,
    topGroups,
    detailRows,
  }
}

export function balancePayload(entity: string, period: string) {
  const scale = scaleOf(entity)
  const weeks = [
    { label: 'W1', value: Math.round(420000 * scale), share: 31.2 },
    { label: 'W2', value: Math.round(310000 * scale), share: 23.0 },
    { label: 'W3', value: Math.round(356000 * scale), share: 26.4 },
    { label: 'W4', value: Math.round(262000 * scale), share: 19.4 },
  ]
  const months = ['2026-09', '2026-10', '2026-11', '2026-12'].map((month, index) => ({
    month,
    value: Math.round((980000 - index * 60000) * scale),
    share: Math.round((28 - index * 2.2) * 10) / 10,
  }))
  return {
    id: 2,
    entity,
    periodDate: period,
    periodLabel: periodLabel(period),
    updatedAt: '2026-12-16 09:40:00',
    kpi: [
      kpi('balance', '均衡率', '76.4%', '四周计划量', 'primary', { delta: '+2.1pt', deltaTone: 'good' }),
      kpi('peak', '峰值占比', '31.2%', '最高周 / 四周', 'up'),
      kpi('empty', '空窗周', '14', '项目存在空周', 'down'),
      kpi('grade', 'A/B 占比', '61%', '项目评级', 'primary'),
    ],
    weeklyDistribution: weeks,
    monthlyTable: months,
    monthlyTotal: { value: months.reduce((sum, row) => sum + row.value, 0), share: 100 },
    ratingDistribution: [
      { label: 'A', value: 18, color: '#1e7a4c' },
      { label: 'B', value: 24, color: '#2563eb' },
      { label: 'C', value: 15, color: '#b7791f' },
      { label: 'D', value: 8, color: '#c2410c' },
      { label: 'E', value: 4, color: '#c0392b' },
    ],
    projectRows: PROJECTS.map((project, index) => ({
      project: project.code,
      planner: project.planner,
      codeCount: 22 - index * 2,
      total4w: Math.round((48000 - index * 4200) * scale),
      weeks: [0, 1, 2, 3].map((week) => Math.round((14000 - index * 800 - week * 900) * scale)),
      peakShare: 28 + index * 2.4,
      peakRatio: 1.4 + index * 0.15,
      emptyWeeks: index % 3,
      balanceRate: 88 - index * 6,
      grade: 'ABCDE'[index % 5],
    })),
  }
}

export function trendPayload(entity: string, start: string, end: string) {
  const from = PERIODS.indexOf(start)
  const to = PERIODS.indexOf(end)
  const dates = PERIODS.slice(from >= 0 ? from : 0, (to >= 0 ? to : PERIODS.length - 1) + 1)
  const labels = dates.map(periodLabel)
  const scale = scaleOf(entity)
  return {
    id: 3,
    entity,
    rangeStartDate: dates[0] ?? start,
    rangeEndDate: dates[dates.length - 1] ?? end,
    rangeStartLabel: periodLabel(dates[0] ?? start),
    rangeEndLabel: periodLabel(dates[dates.length - 1] ?? end),
    updatedAt: '2026-12-16 09:40:00',
    kpi: [
      kpi('trend-vol', '波动率走势', '16.8% → 21.4%', `${dates.length} 个期次`, 'up'),
      kpi('trend-bal', '均衡率走势', '71% → 76%', 'CP 整机', 'primary', { delta: '+5pt', deltaTone: 'good' }),
      kpi('trend-add', '首月新增', '126', '物料条目', 'primary'),
    ],
    periods: dates,
    periodLabels: labels,
    volatilityTrend: {
      all: dates.map((_, index) => wave(2, index, 20, 4)),
      cp: dates.map((_, index) => wave(3, index, 16, 3)),
    },
    volatilityDetail: dates.map((date, index) => ({
      period: periodLabel(date),
      materials: Math.round((420 + index * 12) * scale),
      total3w: Math.round((1600000 + index * 40000) * scale),
      allVol: wave(2, index, 20, 3),
      allDiff: index === 0 ? null : wave(2, index, 0.8, 1.2),
      cpVol: wave(3, index, 16, 2.4),
      cpDiff: index === 0 ? null : wave(3, index, 0.4, 1),
      under10: wave(4, index, 22, 4),
      ge90: Math.round(10 + index * 1.5),
    })),
    distributionPeriods: [
      { code: '<30%', shares: [42, 38, 36, 33], color: '#1a3d7f' },
      { code: '30-60%', shares: [34, 36, 35, 37], color: '#d99b3c' },
      { code: '≥60%', shares: [24, 26, 29, 30], color: '#b9262e' },
    ],
    distributionWeeks: ['W1', 'W2', 'W3', 'W4'],
    balanceTrend: {
      all: dates.map((_, index) => wave(5, index, 70, 4)),
      cp: dates.map((_, index) => wave(6, index, 76, 3)),
    },
    balanceDetail: dates.map((date, index) => ({
      period: periodLabel(date),
      range: '四周',
      total4w: Math.round((1200000 + index * 20000) * scale),
      allBalance: wave(5, index, 70, 3),
      cpBalance: wave(6, index, 76, 2),
      peakRatio: 1.35 + index * 0.04,
      cpWeighted: wave(6, index, 74, 2),
      cpQualified: Math.round(40 + index * 2),
    })),
    productLineSeries: LINES.slice(0, 4).map((line, index) => ({
      name: line.name,
      color: line.color,
      dashed: index === 3,
      values: dates.map((_, periodIndex) => wave(index + 1, periodIndex, 18 + index * 2, 3)),
    })),
    firstMonthRows: dates.map((date, index) => ({
      period: periodLabel(date),
      added: Math.round((28 + index * 4) * scale),
      count: Math.round((90 + index * 6) * scale),
      share: 12 + index,
      topPlanner: PROJECTS[index % PROJECTS.length].planner,
      maxSingle: Math.round((6400 - index * 200) * scale),
    })),
    plannerMatrix: PROJECTS.slice(0, 4).map((project) => ({
      planner: project.planner,
      values: dates.map((_, index) => Math.round((8 + index) * scale)),
    })),
    projectContributions: PROJECTS.map((project, index) => ({
      project: project.code,
      values: dates.map((_, periodIndex) => Math.round((2.4 - index * 0.2 + periodIndex * 0.15) * 100) / 100),
      total: Math.round((12 - index) * 10) / 10,
    })),
  }
}

export function adjustPayload(entity: string, period: string) {
  const scale = scaleOf(entity)
  const labels = PERIODS.map(periodLabel)
  return {
    id: 4,
    entity,
    periodDate: period,
    periodLabel: periodLabel(period),
    updatedAt: '2026-12-16 09:40:00',
    kpi: [
      kpi('adjust', '调整比例', '23.6%', '发生调整的物料', 'up', { delta: '+1.8pt', deltaTone: 'up' }),
      kpi('sku', '调整 SKU', String(Math.round(146 * scale)), '本期', 'primary'),
      kpi('cross', '跨工厂对冲', '18', '数量完全对冲', 'primary'),
      kpi('net', '净调整量', `${Math.round(2.4 * scale)}万`, '增加减减少', 'down'),
    ],
    trend: {
      labels,
      cp: PERIODS.map((_, index) => wave(1, index, 22, 4)),
      all: PERIODS.map((_, index) => wave(2, index, 27, 4)),
    },
    inconsistency: {
      labels: ['手持1组', '消费', '行业', '农机', '手持2组'],
      totals: [42, 36, 28, 18, 22].map((value) => Math.round(value * scale)),
      timeshift: [16, 11, 9, 6, 8].map((value) => Math.round(value * scale)),
      rates: [18.2, 16.4, 14.1, 11.6, 13.3],
    },
    lineSummary: LINES.map((line, index) => ({
      name: line.name,
      total: Math.round((220 - index * 24) * scale),
      adjusted: Math.round((48 - index * 5) * scale),
      ratio: Math.round((22 - index * 1.6) * 10) / 10,
    })),
    projectSummary: PROJECTS.map((project, index) => ({
      project: project.code,
      planner: project.planner,
      total: Math.round((80 - index * 8) * scale),
      adjusted: Math.round((18 - index) * scale),
      ratio: Math.round((24 - index * 2) * 10) / 10,
    })),
    crossSummary: {
      involvedMaterials: Math.round(36 * scale),
      detailRecords: Math.round(74 * scale),
      increase: Math.round(18600 * scale),
      decrease: Math.round(14200 * scale),
      net: Math.round(4400 * scale),
      exactHedge: 8,
      exactTotal: 18,
    },
    crossMaterials: MATERIALS.slice(0, 6).map(([code, desc], index) => ({
      id: index + 1,
      code,
      desc,
      project: PROJECTS[index % PROJECTS.length].code,
      factories: '1000 / 1200',
      increase: Math.round((3200 - index * 200) * scale),
      decrease: Math.round((2800 - index * 180) * scale),
    })),
    crossDetails: MATERIALS.slice(0, 6).map(([code, desc], index) => ({
      id: index + 1,
      code,
      factoryCode: index % 2 === 0 ? '1000' : '1200',
      factoryName: index % 2 === 0 ? '深圳工厂' : '东莞工厂',
      desc,
      project: PROJECTS[index % PROJECTS.length].code,
      previous: Math.round(5000 * scale),
      current: Math.round((5000 + (index % 2 === 0 ? 600 : -480)) * scale),
      change: index % 2 === 0 ? Math.round(600 * scale) : Math.round(-480 * scale),
      direction: index % 2 === 0 ? '增加' : '减少',
    })),
    skuRows: MATERIALS.slice(0, 8).map(([code, desc], index) => ({
      id: index + 1,
      code,
      factory: index % 2 === 0 ? '1000' : '1200',
      factoryName: index % 2 === 0 ? '深圳工厂' : '东莞工厂',
      desc,
      project: PROJECTS[index % PROJECTS.length].code,
      productLine: PROJECTS[index % PROJECTS.length].line,
      planner: PROJECTS[index % PROJECTS.length].planner,
      changedDays: 2 + (index % 4),
      suggested: Math.round((4000 - index * 120) * scale),
      adjusted: Math.round((3600 - index * 80) * scale),
      diff: Math.round((-400 - index * 20) * scale),
      involved: 3 + (index % 3),
    })),
  }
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

export function balanceAnalysisDataRows() {
  return [
    { indicator_item_sort: 1, analysis_object_code: 'BALANCE_WEEK', analysis_object_name: '均衡性分析--计划量周分布', indicator_item_code: 'W1', indicator_item_name: '12-07', indicator_item_qty: 11000, indicator_item_ratio: 0.2, period_start_date: '2026-12-07 00:00:00', last_update_date: '2026-12-21 16:47:59' },
    { indicator_item_sort: 2, analysis_object_code: 'BALANCE_WEEK', analysis_object_name: '均衡性分析--计划量周分布', indicator_item_code: 'W2', indicator_item_name: '12-14', indicator_item_qty: 12000, indicator_item_ratio: 0.2182, period_start_date: '2026-12-07 00:00:00', last_update_date: '2026-12-21 16:47:59' },
    { indicator_item_sort: 3, analysis_object_code: 'BALANCE_WEEK', analysis_object_name: '均衡性分析--计划量周分布', indicator_item_code: 'W3', indicator_item_name: '12-21', indicator_item_qty: 12000, indicator_item_ratio: 0.2182, period_start_date: '2026-12-07 00:00:00', last_update_date: '2026-12-21 16:47:59' },
    { indicator_item_sort: 4, analysis_object_code: 'BALANCE_WEEK', analysis_object_name: '均衡性分析--计划量周分布', indicator_item_code: 'W4', indicator_item_name: '12-28', indicator_item_qty: 11000, indicator_item_ratio: 0.2, period_start_date: '2026-12-07 00:00:00', last_update_date: '2026-12-21 16:47:59' },
    { indicator_item_sort: 5, analysis_object_code: 'BALANCE_WEEK', analysis_object_name: '均衡性分析--计划量周分布', indicator_item_code: 'W5', indicator_item_name: '01-04', indicator_item_qty: 9000, indicator_item_ratio: 0.1636, period_start_date: '2026-12-07 00:00:00', last_update_date: '2026-12-21 16:47:59' },
    { indicator_item_sort: 1, analysis_object_code: 'BALANCE_MONTH', analysis_object_name: '均衡性分析--三个月计划量', indicator_item_code: 'M1', indicator_item_name: '2026-12', indicator_item_qty: 35000, indicator_item_ratio: 0.25, period_start_date: '2026-12-07 00:00:00', last_update_date: '2026-12-21 16:47:59' },
    { indicator_item_sort: 2, analysis_object_code: 'BALANCE_MONTH', analysis_object_name: '均衡性分析--三个月计划量', indicator_item_code: 'M2', indicator_item_name: '2027-01', indicator_item_qty: 35000, indicator_item_ratio: 0.25, period_start_date: '2026-12-07 00:00:00', last_update_date: '2026-12-21 16:47:59' },
    { indicator_item_sort: 3, analysis_object_code: 'BALANCE_MONTH', analysis_object_name: '均衡性分析--三个月计划量', indicator_item_code: 'M3', indicator_item_name: '2027-02', indicator_item_qty: 70000, indicator_item_ratio: 0.5, period_start_date: '2026-12-07 00:00:00', last_update_date: '2026-12-21 16:47:59' },
    { indicator_item_sort: 4, analysis_object_code: 'BALANCE_MONTH', analysis_object_name: '均衡性分析--三个月计划量', indicator_item_code: 'TOTAL', indicator_item_name: '合计', indicator_item_qty: 140000, indicator_item_ratio: 1, period_start_date: '2026-12-07 00:00:00', last_update_date: '2026-12-21 16:47:59' },
    { indicator_item_sort: 2, analysis_object_code: 'BALANCE_GRADE', analysis_object_name: '均衡性分析--评级分布', indicator_item_code: '良', indicator_item_name: '良 80-90%', indicator_item_qty: 1, indicator_item_ratio: null, period_start_date: '2026-12-07 00:00:00', last_update_date: '2026-12-21 16:47:59' },
    { indicator_item_sort: 3, analysis_object_code: 'BALANCE_GRADE', analysis_object_name: '均衡性分析--评级分布', indicator_item_code: '一般', indicator_item_name: '一般 60-80%', indicator_item_qty: 2, indicator_item_ratio: null, period_start_date: '2026-12-07 00:00:00', last_update_date: '2026-12-21 16:47:59' },
  ]
}

export function balanceProjectRows() {
  return [
    { project_code: '其他', planner_code: 'ALL_PRODUCTS', planner_name: '所有产品', material_count: 1, total_w4: 2199, w1: 1388, w2: 729, w3: 82, w4: 0, peak_share: 63.12, peak_ratio: 1692.68, empty_weeks: 1, balance_rate: 60.28, grade: '一般', last_update_date: '2026-12-21 16:47:59' },
    { project_code: '型号1', planner_code: 'ALL_PRODUCTS', planner_name: '所有产品', material_count: 86, total_w4: 178883, w1: 84893, w2: 46291, w3: 47699, w4: 0, peak_share: 47.46, peak_ratio: 183.39, empty_weeks: 1, balance_rate: 81.17, grade: '良', last_update_date: '2026-12-21 16:47:59' },
    { project_code: '型号3', planner_code: 'ALL_PRODUCTS', planner_name: '所有产品', material_count: 96, total_w4: 251454, w1: 149498, w2: 54500, w3: 47456, w4: 0, peak_share: 59.45, peak_ratio: 315.02, empty_weeks: 1, balance_rate: 65.17, grade: '一般', last_update_date: '2026-12-21 16:47:59' },
  ]
}

