import { parseNullableNumber, parseNumber, round1, round2 } from './calc'
import type {
  MpsApiKpi,
  MpsBalanceProjectApi,
  MpsBalanceResponse,
  MpsOperationAnalysisDataApi,
  MpsOperationBalanceProjectApi,
} from './apiTypes'

const RATING_BUCKETS = [
  { code: '优', label: '优 ≥90%', color: '#1e9e5a' },
  { code: '良', label: '良 80-90%', color: '#2f6fed' },
  { code: '一般', label: '一般 60-80%', color: '#f0a020' },
  { code: '差', label: '差 <60%', color: '#e0483e' },
] as const

function sortValue(value: unknown) {
  return parseNullableNumber(value) ?? Number.MAX_SAFE_INTEGER
}

function gradeOf(rate: number) {
  if (rate >= 90) return '优'
  if (rate >= 80) return '良'
  if (rate >= 60) return '一般'
  return '差'
}

function buildWeeklyDistribution(rows: MpsOperationAnalysisDataApi[]) {
  const weekRows = rows
    .filter((row) => row.analysis_object_code === 'BALANCE_WEEK')
    .slice()
    .sort((a, b) => sortValue(a.indicator_item_sort) - sortValue(b.indicator_item_sort))
    .slice(0, 8)
    .map((row) => ({
      label: String(row.indicator_item_name || row.indicator_item_code || ''),
      value: parseNumber(row.indicator_item_qty),
    }))
  const total = weekRows.reduce((sum, row) => sum + row.value, 0)
  return weekRows.map((row) => ({
    ...row,
    share: total > 0 ? (row.value / total) * 100 : 0,
  }))
}

function buildMonthly(rows: MpsOperationAnalysisDataApi[]) {
  const isTotal = (row: MpsOperationAnalysisDataApi) =>
    String(row.indicator_item_code || '').toUpperCase() === 'TOTAL' || row.indicator_item_name === '合计'

  const monthRows = rows
    .filter((row) => row.analysis_object_code === 'BALANCE_MONTH' && !isTotal(row))
    .slice()
    .sort((a, b) => sortValue(a.indicator_item_sort) - sortValue(b.indicator_item_sort))
    .slice(0, 3)
    .map((row) => ({
      month: String(row.indicator_item_name || row.indicator_item_code || ''),
      value: parseNumber(row.indicator_item_qty),
    }))

  const total = monthRows.reduce((sum, row) => sum + row.value, 0)
  const monthlyTable = monthRows.map((row) => ({
    ...row,
    share: total > 0 ? (row.value / total) * 100 : 0,
  }))
  const monthlyTotal = {
    value: total,
    share: total > 0 ? 100 : 0,
  }

  return { monthlyTable, monthlyTotal }
}

function buildRatingDistribution(projectRows: MpsBalanceProjectApi[]) {
  return RATING_BUCKETS.map((bucket) => ({
    label: bucket.label,
    value: projectRows.filter((row) => row.grade === bucket.code).length,
    color: bucket.color,
  }))
}

function buildProjectRows(rows: MpsOperationBalanceProjectApi[]): MpsBalanceProjectApi[] {
  return rows
    .map((row) => {
      const balanceRate = parseNumber(row.balance_rate)
      const peakRatio = parseNullableNumber(row.peak_ratio)
      return {
        project: String(row.project_code || ''),
        planner: String(row.planner_name || row.planner_code || ''),
        codeCount: Math.round(parseNumber(row.material_count)),
        total4w: parseNumber(row.total_w4),
        weeks: projectWeeks(row),
        peakShare: parseNumber(row.peak_share),
        peakRatio: peakRatio == null ? null : peakRatio / 100,
        emptyWeeks: Math.round(parseNumber(row.empty_weeks)),
        balanceRate,
        grade: String(row.grade || gradeOf(balanceRate)),
      }
    })
    .sort((a, b) => b.total4w - a.total4w)
}

function fourWeekBalanceRate(weeks: number[]) {
  const total = weeks.reduce((sum, value) => sum + value, 0)
  if (total <= 0) return 0
  const average = total / 4
  const absoluteDeviation = weeks.reduce((sum, value) => sum + Math.abs(value - average), 0)
  return round1((1 - absoluteDeviation / (1.5 * total)) * 100)
}

function projectWeeks(row: MpsOperationBalanceProjectApi) {
  return [row.w1, row.w2, row.w3, row.w4].map((value) => parseNumber(value))
}

function aggregateBalanceRate(rows: MpsOperationBalanceProjectApi[]) {
  const weeklyTotals = [0, 0, 0, 0]
  for (const row of rows) {
    const weeks = projectWeeks(row)
    for (let index = 0; index < 4; index += 1) weeklyTotals[index] += weeks[index]
  }
  return fourWeekBalanceRate(weeklyTotals)
}

function buildKpis(
  analysisRows: MpsOperationAnalysisDataApi[],
  projectRowsRaw: MpsOperationBalanceProjectApi[],
  previousProjectRowsRaw: MpsOperationBalanceProjectApi[] = [],
): MpsApiKpi[] {
  const projects = projectRowsRaw.map((row) => ({
    balanceRate: parseNumber(row.balance_rate),
    total4w: parseNumber(row.total_w4),
    computedRate: fourWeekBalanceRate(projectWeeks(row)),
  }))
  const projectCount = projects.length
  const overallRate = aggregateBalanceRate(projectRowsRaw)

  const totalWeight = projects.reduce((sum, row) => sum + row.total4w, 0)
  const weightedRate = totalWeight > 0
    ? round1(projects.reduce((sum, row) => sum + row.computedRate * row.total4w, 0) / totalWeight)
    : 0

  const positiveWeeks = analysisRows
    .filter((row) => row.analysis_object_code === 'BALANCE_WEEK')
    .map((row) => parseNumber(row.indicator_item_qty))
    .filter((value) => value > 0)
  const peakRatio = positiveWeeks.length
    ? Math.max(...positiveWeeks) / Math.min(...positiveWeeks)
    : null

  const qualified = projects.filter((row) => row.balanceRate >= 80).length
  const qualifiedShare = projectCount ? round2((qualified / projectCount) * 100) : 0

  let rateDelta = ''
  let rateDeltaTone = ''
  if (previousProjectRowsRaw.length) {
    const previousRate = aggregateBalanceRate(previousProjectRowsRaw)
    const diff = round1(overallRate - previousRate)
    if (diff === 0) {
      rateDelta = `持平（上期 ${previousRate.toFixed(1)}%）`
      rateDeltaTone = 'neutral'
    } else if (diff > 0) {
      rateDelta = `↑ ${diff.toFixed(1)} 个点（上期 ${previousRate.toFixed(1)}%）`
      rateDeltaTone = 'good'
    } else {
      rateDelta = `↓ ${Math.abs(diff).toFixed(1)} 个点（上期 ${previousRate.toFixed(1)}%）`
      rateDeltaTone = 'up'
    }
  }

  return [
    {
      key: 'rate',
      label: `前四周均衡率 · 评级 ${gradeOf(overallRate)}`,
      value: `${overallRate.toFixed(1)}%`,
      hint: `${projectCount} 个项目汇总`,
      tone: 'primary',
      delta: rateDelta || undefined,
      deltaTone: rateDeltaTone || undefined,
    },
    {
      key: 'peakRatio',
      label: '峰谷比（最大周÷最小周）',
      value: peakRatio == null ? '—' : peakRatio.toFixed(2),
      hint: '理想 1.00',
      tone: 'primary',
    },
    {
      key: 'weighted',
      label: '项目量加权均衡率',
      value: `${weightedRate.toFixed(1)}%`,
      hint: `${projectCount} 个项目`,
      tone: 'primary',
    },
    {
      key: 'qualified',
      label: '达标项目数（≥80%）',
      value: String(qualified),
      hint: `占 ${qualifiedShare.toFixed(2)}%`,
      tone: 'primary',
    },
  ]
}

function latestTimestamp(rows: Array<{ last_update_date?: string | null }>) {
  let latest = ''
  for (const row of rows) {
    const value = String(row.last_update_date || '')
    if (value > latest) latest = value
  }
  return latest
}

export function buildBalanceResponse(input: {
  analysisRows: MpsOperationAnalysisDataApi[]
  projectRows: MpsOperationBalanceProjectApi[]
  previousProjectRows?: MpsOperationBalanceProjectApi[]
  entity: string
  period: string
}): MpsBalanceResponse {
  const kpi = buildKpis(input.analysisRows, input.projectRows, input.previousProjectRows)
  const weeklyDistribution = buildWeeklyDistribution(input.analysisRows)
  const { monthlyTable, monthlyTotal } = buildMonthly(input.analysisRows)
  const projectRows = buildProjectRows(input.projectRows)
  const ratingDistribution = buildRatingDistribution(projectRows)

  return {
    id: 0,
    entity: input.entity,
    periodDate: input.period,
    periodLabel: input.period,
    updatedAt: latestTimestamp([...input.analysisRows, ...input.projectRows]),
    kpi,
    weeklyDistribution,
    monthlyTable,
    monthlyTotal,
    ratingDistribution,
    projectRows,
  }
}
