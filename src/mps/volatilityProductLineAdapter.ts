import { parseNullableNumber, round1, round2 } from './calc'
import type { MpsOperationVolatilityProductLineApi } from './apiTypes'
import type { ProductLineSummary } from './types'

const WEEK_KEYS = ['bk_qty_001', 'bk_qty_002', 'bk_qty_003'] as const
const EXCLUDED_LINES = new Set(['', '未分类'])

type ProductLineRow = MpsOperationVolatilityProductLineApi & Record<string, unknown>

interface LineBucket {
  name: string
  current: MpsOperationVolatilityProductLineApi[]
  previous: MpsOperationVolatilityProductLineApi[]
  order: number
}

function pickScopeRows(rows: MpsOperationVolatilityProductLineApi[], entity?: string) {
  const scopes = new Set(
    rows
      .map((row) => String(row.material_scope_type ?? '').trim().toUpperCase())
      .filter(Boolean),
  )
  if (!scopes.size) return rows
  const wanted = String(entity ?? '').trim().toUpperCase()
  let scope = ''
  if (wanted && scopes.has(wanted)) scope = wanted
  else if (scopes.has('ALL')) scope = 'ALL'
  else scope = Array.from(scopes)[0]
  return rows.filter((row) => String(row.material_scope_type ?? '').trim().toUpperCase() === scope)
}

function sumWeeks(rows: MpsOperationVolatilityProductLineApi[]) {
  return WEEK_KEYS.map((key) =>
    rows.reduce(
      (sum, row) => sum + (parseNullableNumber((row as ProductLineRow)[key]) ?? 0),
      0,
    ),
  )
}

function sumField(
  rows: MpsOperationVolatilityProductLineApi[],
  key: keyof MpsOperationVolatilityProductLineApi,
) {
  let total = 0
  let found = false
  for (const row of rows) {
    const value = parseNullableNumber((row as ProductLineRow)[key])
    if (value == null) continue
    total += value
    found = true
  }
  return found ? total : null
}

function weightedField(
  rows: MpsOperationVolatilityProductLineApi[],
  valueKey: keyof MpsOperationVolatilityProductLineApi,
  weightKey: keyof MpsOperationVolatilityProductLineApi,
) {
  let weightTotal = 0
  let weightedTotal = 0
  let fallback: number | null = null
  for (const row of rows) {
    const value = parseNullableNumber((row as ProductLineRow)[valueKey])
    if (value == null) continue
    if (fallback == null) fallback = value
    const weight = parseNullableNumber((row as ProductLineRow)[weightKey])
    if (weight != null && weight > 0) {
      weightedTotal += value * weight
      weightTotal += weight
    }
  }
  return weightTotal > 0 ? weightedTotal / weightTotal : fallback
}

/**
 * 各产品线波动汇总：
 * - 数据来自 themetis_data.mps_operation_volatility_product_line
 * - 3周需求量取 bk_qty_005（3周合计），缺失时取 volatility_influence_qty 或 W1~W3 汇总
 * - 加权波动率、对整体贡献直接使用表中预计算字段
 * - 需求占比 = 产品线3周需求量 / 当前口径所有产品线3周需求量合计
 * - 计算量 GAP / 波动比例 = 本期与上期三周需求量之差及比例
 */
export function buildVolatilityProductLines(
  rows: MpsOperationVolatilityProductLineApi[],
  entity?: string,
): ProductLineSummary[] {
  const scoped = pickScopeRows(rows ?? [], entity)
  const buckets = new Map<string, LineBucket>()
  let order = 0
  for (const row of scoped) {
    const name = String(row.product_line ?? '').trim() || '未分类'
    const figure = String(row.figure_code ?? '').trim().toUpperCase()
    let bucket = buckets.get(name)
    if (!bucket) {
      bucket = { name, current: [], previous: [], order: order++ }
      buckets.set(name, bucket)
    }
    if (figure === 'PREVIOUS') bucket.previous.push(row)
    else bucket.current.push(row)
  }

  const drafts = Array.from(buckets.values())
    .filter((bucket) => !EXCLUDED_LINES.has(bucket.name))
    .map((bucket) => {
      const metricRows = bucket.current.length ? bucket.current : bucket.previous
      const currentWeeks = sumWeeks(bucket.current)
      const previousWeeks = sumWeeks(bucket.previous)
      const current3w =
        sumField(bucket.current, 'bk_qty_005') ??
        sumField(metricRows, 'volatility_influence_qty') ??
        currentWeeks.reduce((sum, value) => sum + value, 0)
      const previous3w =
        sumField(bucket.previous, 'bk_qty_005') ??
        sumField(metricRows, 'volatility_influence_previous_qty') ??
        previousWeeks.reduce((sum, value) => sum + value, 0)
      const weightedVolatility =
        weightedField(metricRows, 'weighting_volatility_ratio', 'volatility_influence_qty') ?? 0
      const materialCount = Math.round(
        sumField(metricRows, 'material_count') ??
          sumField(metricRows, 'bk_qty_007') ??
          0,
      )
      const contributionField = sumField(metricRows, 'per_influence_degree')
      const calcGap = current3w - previous3w
      const calcVolRatio =
        previous3w > 0 ? round1((calcGap / previous3w) * 100) : 0
      return {
        name: bucket.name,
        weightedVolatility,
        calcGap,
        calcVolRatio,
        demand3w: current3w,
        materialCount,
        contributionField,
      }
    })

  const totalDemand3w = drafts.reduce((sum, row) => sum + row.demand3w, 0)

  return drafts
    .map<ProductLineSummary>((row) => ({
      name: row.name,
      weightedVolatility: row.weightedVolatility,
      calcGap: row.calcGap,
      calcVolRatio: row.calcVolRatio,
      demand3w: row.demand3w,
      demandShare: totalDemand3w > 0 ? round1((row.demand3w / totalDemand3w) * 100) : 0,
      materialCount: row.materialCount,
      contribution:
        row.contributionField != null
          ? round2(row.contributionField)
          : totalDemand3w > 0
            ? round2((row.weightedVolatility * row.demand3w) / totalDemand3w)
            : 0,
    }))
    .sort(
      (a, b) =>
        b.contribution - a.contribution ||
        b.demand3w - a.demand3w ||
        a.name.localeCompare(b.name),
    )
}
