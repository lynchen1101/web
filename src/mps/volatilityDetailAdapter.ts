import { parseNullableNumber, round1, round2 } from './calc'
import type { MpsOperationVolatilityDataApi } from './apiTypes'
import type { DetailRow } from './types'

const WEEK_KEYS = ['bk_qty_001', 'bk_qty_002', 'bk_qty_003', 'bk_qty_004'] as const
const WEEK_WEIGHTS = [0.6, 0.3, 0.1] as const
const MAX_WEEK_RATIO = 100

type VolatilityRow = MpsOperationVolatilityDataApi & Record<string, unknown>

interface MaterialGroup {
  code: string
  current: MpsOperationVolatilityDataApi[]
  previous: MpsOperationVolatilityDataApi[]
  order: number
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

function pickText(
  rows: MpsOperationVolatilityDataApi[],
  key: keyof MpsOperationVolatilityDataApi,
): string {
  for (const row of rows) {
    const value = (row as VolatilityRow)[key]
    if (value != null && String(value).trim() !== '') return String(value).trim()
  }
  return ''
}

function pickMetaText(
  current: MpsOperationVolatilityDataApi[],
  previous: MpsOperationVolatilityDataApi[],
  key: keyof MpsOperationVolatilityDataApi,
) {
  return pickText(current, key) || pickText(previous, key)
}

function rowQty(row: MpsOperationVolatilityDataApi, key: (typeof WEEK_KEYS)[number]) {
  return parseNullableNumber((row as VolatilityRow)[key]) ?? 0
}

function sumWeeks(rows: MpsOperationVolatilityDataApi[]): [number, number, number, number] {
  return WEEK_KEYS.map((key) => rows.reduce((total, row) => total + rowQty(row, key), 0)) as [
    number,
    number,
    number,
    number,
  ]
}

function sumThrough(weeks: number[], endIndex: number) {
  let total = 0
  for (let index = 0; index <= endIndex; index += 1) total += weeks[index] ?? 0
  return total
}

function sumField(
  rows: MpsOperationVolatilityDataApi[],
  key: keyof MpsOperationVolatilityDataApi,
) {
  let total = 0
  let found = false
  for (const row of rows) {
    const raw = (row as VolatilityRow)[key]
    if (raw == null || String(raw).trim() === '') continue
    const value = parseNullableNumber(raw)
    if (value == null) continue
    total += value
    found = true
  }
  return found ? total : null
}

function weightedField(
  rows: MpsOperationVolatilityDataApi[],
  valueKey: keyof MpsOperationVolatilityDataApi,
  weightKey: keyof MpsOperationVolatilityDataApi,
) {
  let weightTotal = 0
  let weightedTotal = 0
  let fallback: number | null = null
  for (const row of rows) {
    const value = parseNullableNumber((row as VolatilityRow)[valueKey])
    if (value == null) continue
    if (fallback == null) fallback = value
    const weight = parseNullableNumber((row as VolatilityRow)[weightKey])
    if (weight != null && weight > 0) {
      weightedTotal += value * weight
      weightTotal += weight
    }
  }
  if (weightTotal > 0) return weightedTotal / weightTotal
  return fallback
}

/** 字段缺失时按文档第四点兜底计算波动率 */
function calcVolatility(current: number[], previous: number[], excluded: boolean) {
  if (excluded) return 0
  let weightedSum = 0
  let weightTotal = 0
  for (let index = 0; index < WEEK_WEIGHTS.length; index += 1) {
    const hasData = (current[index] ?? 0) !== 0 || (previous[index] ?? 0) !== 0
    if (!hasData) continue
    const currentCum = sumThrough(current, index)
    const previousCum = sumThrough(previous, index)
    const deviation = Math.abs(currentCum - previousCum)
    const ratio =
      previousCum === 0
        ? deviation === 0
          ? 0
          : MAX_WEEK_RATIO
        : Math.min(MAX_WEEK_RATIO, (deviation / previousCum) * 100)
    weightedSum += ratio * WEEK_WEIGHTS[index]
    weightTotal += WEEK_WEIGHTS[index]
  }
  return weightTotal > 0 ? weightedSum / weightTotal : 0
}

function numericId(rows: MpsOperationVolatilityDataApi[], fallback: number) {
  for (const row of rows) {
    const value = Number(row.id)
    if (Number.isFinite(value) && value > 0) return value
  }
  return fallback
}

export function buildVolatilityDetailRows(
  rows: MpsOperationVolatilityDataApi[],
  entity?: string,
): DetailRow[] {
  const scoped = pickScopeRows(rows ?? [], entity)
  const groups = new Map<string, MaterialGroup>()
  let order = 0
  for (const row of scoped) {
    const code = String(row.material ?? '').trim()
    if (!code) continue
    const figure = String(row.figure_code ?? '').trim().toUpperCase()
    if (figure !== 'CURRENT' && figure !== 'PREVIOUS') continue
    let group = groups.get(code)
    if (!group) {
      group = { code, current: [], previous: [], order: order++ }
      groups.set(code, group)
    }
    if (figure === 'CURRENT') group.current.push(row)
    else group.previous.push(row)
  }

  const drafts = Array.from(groups.values()).map((group) => {
    const currentWeeks = sumWeeks(group.current)
    const previousWeeks = sumWeeks(group.previous)
    const currentTotalField = sumField(group.current, 'bk_qty_005')
    const previousTotalField = sumField(group.previous, 'bk_qty_005')
    const currentTotal = currentTotalField ?? currentWeeks.reduce((sum, value) => sum + value, 0)
    const previousTotal = previousTotalField ?? previousWeeks.reduce((sum, value) => sum + value, 0)
    const current3w = sumThrough(currentWeeks, 2)
    const previous3w = sumThrough(previousWeeks, 2)
    // 新品：上期整个计划周都没有计划量、本期首次排产，无基线，不计入波动率与影响度
    const excluded = previousTotal === 0 && currentTotal > 0
    const fallbackVolatility = calcVolatility(currentWeeks, previousWeeks, excluded)
    // 表中已按 CURRENT 行写入预计算指标，多供应单元时按数量加权/求和汇总
    const metricRows = group.current.length ? group.current : group.previous
    const fieldVolatility = weightedField(
      metricRows,
      'weighting_volatility_ratio',
      'volatility_influence_qty',
    )
    const fieldImpact = sumField(metricRows, 'per_influence_degree')
    const fieldCalcRatio = weightedField(
      metricRows,
      'volatility_ratio',
      'volatility_influence_previous_qty',
    )
    const fieldGap = sumField(metricRows, 'gap_qty')
    const volatility = excluded ? 0 : fieldVolatility ?? round1(fallbackVolatility)
    const fallbackGap = current3w - previous3w
    const calcGap = fieldGap ?? fallbackGap
    const calcVolRatio =
      fieldCalcRatio ??
      (previous3w === 0 ? (current3w > 0 ? 100 : 0) : round1((fallbackGap / previous3w) * 100))
    const reason = pickMetaText(group.current, group.previous, 'reason')
    const lastUpdate = pickMetaText(group.current, group.previous, 'last_update_date')
    return {
      id: numericId(group.current, numericId(group.previous, group.order + 1)),
      code: group.code,
      name: '',
      version: '',
      productLine: pickMetaText(group.current, group.previous, 'product_line') || '未分类',
      projectCode: pickMetaText(group.current, group.previous, 'project_code'),
      planner:
        pickMetaText(group.current, group.previous, 'planner_name') ||
        pickMetaText(group.current, group.previous, 'planner_code'),
      current: currentWeeks,
      previous: previousWeeks,
      totalCurrent: currentTotal,
      totalPrevious: previousTotal,
      preciseVolatility: excluded ? 0 : fieldVolatility ?? fallbackVolatility,
      volatility,
      current3w,
      excluded,
      fallbackImpact: fieldImpact,
      calcVolRatio,
      calcGap,
      reason,
      reasonAt: reason && lastUpdate ? lastUpdate.replace('T', ' ').slice(0, 16) : undefined,
      note: pickMetaText(group.current, group.previous, 'remarks'),
      highVol: !excluded && volatility >= 10,
    }
  })

  // 兜底：字段缺失时用该口径所有编码本期三周总量作为“对整体影响”分母
  const totalCurrent3w = drafts.reduce((sum, row) => sum + row.current3w, 0)

  return drafts.map<DetailRow>((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    version: row.version,
    productLine: row.productLine,
    projectCode: row.projectCode,
    planner: row.planner,
    current: row.current,
    previous: row.previous,
    totalCurrent: row.totalCurrent,
    totalPrevious: row.totalPrevious,
    volatility: row.volatility,
    impact:
      row.excluded
        ? 0
        : row.fallbackImpact != null
          ? round2(row.fallbackImpact)
          : totalCurrent3w <= 0
            ? 0
            : round2((row.preciseVolatility * row.current3w) / totalCurrent3w),
    calcVolRatio: row.calcVolRatio,
    calcGap: row.calcGap,
    reason: row.reason,
    reasonAt: row.reasonAt,
    note: row.note,
    highVol: row.highVol,
    excluded: row.excluded,
  }))
}
