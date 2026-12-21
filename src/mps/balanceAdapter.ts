import { parseNullableNumber, parseNumber } from './calc'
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
  return rows
    .filter((row) => row.analysis_object_code === 'BALANCE_WEEK')
    .slice()
    .sort((a, b) => sortValue(a.indicator_item_sort) - sortValue(b.indicator_item_sort))
    .map((row) => ({
      label: String(row.indicator_item_name || row.indicator_item_code || ''),
      value: parseNumber(row.indicator_item_qty),
      share: parseNumber(row.indicator_item_ratio) * 100,
    }))
}

function buildMonthly(rows: MpsOperationAnalysisDataApi[]) {
  const monthRows = rows
    .filter((row) => row.analysis_object_code === 'BALANCE_MONTH')
    .slice()
    .sort((a, b) => sortValue(a.indicator_item_sort) - sortValue(b.indicator_item_sort))

  const isTotal = (row: MpsOperationAnalysisDataApi) =>
    String(row.indicator_item_code || '').toUpperCase() === 'TOTAL' || row.indicator_item_name === '合计'

  const monthlyTable = monthRows
    .filter((row) => !isTotal(row))
    .map((row) => ({
      month: String(row.indicator_item_name || row.indicator_item_code || ''),
      value: parseNumber(row.indicator_item_qty),
      share: parseNumber(row.indicator_item_ratio) * 100,
    }))

  const totalRow = monthRows.find(isTotal)
  const monthlyTotal = totalRow
    ? {
        value: parseNumber(totalRow.indicator_item_qty),
        share: parseNumber(totalRow.indicator_item_ratio) * 100,
      }
    : {
        value: monthlyTable.reduce((sum, row) => sum + row.value, 0),
        share: monthlyTable.reduce((sum, row) => sum + row.share, 0),
      }

  return { monthlyTable, monthlyTotal }
}

function buildRatingDistribution(rows: MpsOperationAnalysisDataApi[]) {
  const gradeRows = rows
    .filter((row) => row.analysis_object_code === 'BALANCE_GRADE')
    .slice()
    .sort((a, b) => sortValue(a.indicator_item_sort) - sortValue(b.indicator_item_sort))

  const used = new Set<MpsOperationAnalysisDataApi>()
  const standard = RATING_BUCKETS.map((bucket) => {
    const matched = gradeRows.find((row) => {
      const code = String(row.indicator_item_code || '').trim()
      return code === bucket.code || code.startsWith(bucket.code)
    })
    if (matched) used.add(matched)
    return {
      label: matched ? String(matched.indicator_item_name || bucket.label) : bucket.label,
      value: matched ? parseNumber(matched.indicator_item_qty) : 0,
      color: bucket.color,
    }
  })

  const extra = gradeRows
    .filter((row) => !used.has(row))
    .map((row, index) => ({
      label: String(row.indicator_item_name || row.indicator_item_code || ''),
      value: parseNumber(row.indicator_item_qty),
      color: RATING_BUCKETS[index % RATING_BUCKETS.length].color,
    }))

  return [...standard, ...extra]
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
        weeks: [row.w1, row.w2, row.w3, row.w4].map((value) => parseNumber(value)),
        peakShare: parseNumber(row.peak_share),
        peakRatio: peakRatio == null ? null : peakRatio / 100,
        emptyWeeks: Math.round(parseNumber(row.empty_weeks)),
        balanceRate,
        grade: String(row.grade || gradeOf(balanceRate)),
      }
    })
    .sort((a, b) => b.total4w - a.total4w)
}

function buildKpis(
  analysisRows: MpsOperationAnalysisDataApi[],
  projectRowsRaw: MpsOperationBalanceProjectApi[],
): MpsApiKpi[] {
  const projects = projectRowsRaw.map((row) => ({
    balanceRate: parseNumber(row.balance_rate),
    total4w: parseNumber(row.total_w4),
  }))
  const projectCount = projects.length
  const averageRate = projectCount
    ? projects.reduce((sum, row) => sum + row.balanceRate, 0) / projectCount
    : 0
  const totalQty = projects.reduce((sum, row) => sum + row.total4w, 0)
  const weightedRate = totalQty > 0
    ? projects.reduce((sum, row) => sum + row.total4w * row.balanceRate, 0) / totalQty
    : averageRate

  const positiveWeeks = analysisRows
    .filter((row) => row.analysis_object_code === 'BALANCE_WEEK')
    .map((row) => parseNumber(row.indicator_item_qty))
    .filter((value) => value > 0)
  const peakRatio = positiveWeeks.length
    ? Math.max(...positiveWeeks) / Math.min(...positiveWeeks)
    : null

  const qualified = projects.filter((row) => row.balanceRate >= 80).length
  const qualifiedShare = projectCount ? (qualified / projectCount) * 100 : 0

  return [
    {
      key: 'rate',
      label: `前四周均衡率 · 评级 ${gradeOf(averageRate)}`,
      value: `${averageRate.toFixed(1)}%`,
      hint: `${projectCount} 个项目均值`,
      tone: 'primary',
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
      hint: `占 ${qualifiedShare.toFixed(1)}%`,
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
  entity: string
  period: string
}): MpsBalanceResponse {
  const kpi = buildKpis(input.analysisRows, input.projectRows)
  const weeklyDistribution = buildWeeklyDistribution(input.analysisRows)
  const { monthlyTable, monthlyTotal } = buildMonthly(input.analysisRows)
  const ratingDistribution = buildRatingDistribution(input.analysisRows)
  const projectRows = buildProjectRows(input.projectRows)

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
