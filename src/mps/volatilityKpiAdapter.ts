import { fmtInt, fmtSignedInt, parseNullableNumber, round1 } from './calc'
import type { MpsOperationVolatilityDataApi } from './apiTypes'
import type { KpiItem } from './types'

const WEEK_KEYS = ['bk_qty_001', 'bk_qty_002', 'bk_qty_003'] as const

type VolatilityRow = MpsOperationVolatilityDataApi & Record<string, unknown>

interface MaterialBucket {
  code: string
  current: MpsOperationVolatilityDataApi[]
  previous: MpsOperationVolatilityDataApi[]
}

function pickScopeRows(rows: MpsOperationVolatilityDataApi[], entity?: string) {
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

function sumNullable(
  rows: MpsOperationVolatilityDataApi[],
  key: keyof MpsOperationVolatilityDataApi,
) {
  let total = 0
  let found = false
  for (const row of rows) {
    const value = parseNullableNumber((row as VolatilityRow)[key])
    if (value == null) continue
    total += value
    found = true
  }
  return found ? total : null
}

function sumWeeks(rows: MpsOperationVolatilityDataApi[]) {
  return WEEK_KEYS.reduce(
    (total, key) =>
      total +
      rows.reduce(
        (sum, row) => sum + (parseNullableNumber((row as VolatilityRow)[key]) ?? 0),
        0,
      ),
    0,
  )
}

/**
 * 顶部 KPI（文档顶部文字口径，数据来自 themetis_data.mps_operation_volatility_data）：
 * - 整体加权波动率 = ∑(本期物料波动率 × 物料本期三周量) / 所有物料本期三周量合计 × 100%
 * - 计算量波动比例 = (本期三周量合计 - 上期三周量合计) / 上期三周量合计 × 100%
 * - 波动为 0% 的占比 = 波动率为 0 的物料数 / 有实际需求物料数
 * - 波动 <10% 占比 = 波动率小于 10% 的物料数 / 有实际需求物料数 × 100%
 * 有实际需求物料：本期三周量合计 > 0 的物料
 */
export function buildVolatilityKpis(
  rows: MpsOperationVolatilityDataApi[],
  entity?: string,
): KpiItem[] {
  const scoped = pickScopeRows(rows ?? [], entity)
  const buckets = new Map<string, MaterialBucket>()
  for (const row of scoped) {
    const code = String(row.material ?? '').trim()
    if (!code) continue
    let bucket = buckets.get(code)
    if (!bucket) {
      bucket = { code, current: [], previous: [] }
      buckets.set(code, bucket)
    }
    const figure = String(row.figure_code ?? '').trim().toUpperCase()
    if (figure === 'PREVIOUS') bucket.previous.push(row)
    else bucket.current.push(row)
  }

  let totalCurrent3w = 0
  let totalPrevious3w = 0
  let weightedSum = 0
  let demandCount = 0
  let zeroCount = 0
  let underTenCount = 0

  for (const bucket of buckets.values()) {
    const metricRows = bucket.current.length ? bucket.current : bucket.previous
    const current3w =
      sumNullable(bucket.current, 'volatility_influence_qty') ?? sumWeeks(bucket.current)
    const previous3w =
      sumNullable(bucket.current, 'volatility_influence_previous_qty') ??
      sumNullable(metricRows, 'volatility_influence_previous_qty') ??
      sumWeeks(bucket.previous)

    let volatilityWeightTotal = 0
    let volatilityWeightedTotal = 0
    let fallbackVolatility: number | null = null
    for (const row of metricRows) {
      const value = parseNullableNumber((row as VolatilityRow).weighting_volatility_ratio)
      if (value == null) continue
      if (fallbackVolatility == null) fallbackVolatility = value
      const weight =
        parseNullableNumber((row as VolatilityRow).volatility_influence_qty) ?? 0
      if (weight > 0) {
        volatilityWeightedTotal += value * weight
        volatilityWeightTotal += weight
      }
    }
    const volatility =
      volatilityWeightTotal > 0
        ? volatilityWeightedTotal / volatilityWeightTotal
        : fallbackVolatility ?? 0

    totalCurrent3w += current3w
    totalPrevious3w += previous3w
    weightedSum += volatility * current3w

    if (current3w > 0) {
      demandCount += 1
      if (volatility === 0) zeroCount += 1
      if (volatility < 10) underTenCount += 1
    }
  }

  const overallVolatility = totalCurrent3w > 0 ? round1(weightedSum / totalCurrent3w) : 0
  const gap = totalCurrent3w - totalPrevious3w
  const calcVolRatio =
    totalPrevious3w > 0 ? round1((gap / totalPrevious3w) * 100) : null
  const zeroShare = demandCount > 0 ? round1((zeroCount / demandCount) * 100) : 0
  const underTenShare = demandCount > 0 ? round1((underTenCount / demandCount) * 100) : 0

  return [
    {
      key: 'volatility',
      label: '整体加权波动率',
      value: `${overallVolatility.toFixed(1)}%`,
      hint: '',
      tone: 'up',
    },
    {
      key: 'calcRatio',
      label: '计算量波动比例',
      value: calcVolRatio == null ? '—' : `${calcVolRatio.toFixed(1)}%`,
      hint: `计算GAP ${fmtSignedInt(gap)} 件（上期三周量 ${fmtInt(totalPrevious3w)}）`,
      tone: 'primary',
    },
    {
      key: 'zeroRatio',
      label: `波动为 0% 的占比（${zeroCount}/${demandCount}）`,
      value: `${zeroShare.toFixed(1)}%`,
      hint: '',
      tone: 'down',
    },
    {
      key: 'underTenRatio',
      label: `波动<10% 占比（${underTenCount}/${demandCount}）`,
      value: `${underTenShare.toFixed(1)}%`,
      hint: '',
      tone: 'down',
    },
  ]
}
