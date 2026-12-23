export const COMMIT_FIGURE_WEEK = 'DUN-WEEK'
/** 实际到料 */
export const COMMIT_SOURCE_ACTUAL = 'RECEIVE'
/** 供应商承诺 */
export const COMMIT_SOURCE_SUPPLIER = 'SYS_FIG_SUPPLIER_COMMIT_QTY'
/** 叫料计划 */
export const COMMIT_SOURCE_CALL = 'SYS_FIG_MATERIAL_CALL_QTY'

export type DeliveryCompleteRow = {
  planningPeriodCode: unknown
  jitPeriodCode: unknown
  organizationCode: unknown
  material: unknown
  materialCategoryLv1: unknown
  materialCategoryLv2: unknown
  materialCategoryLv3: unknown
  bucketFromDate: unknown
  bucketQty: unknown
  figureCode: unknown
  sourceCode: unknown
}

export type CommitAchieveFilters = {
  startDate: string
  endDate: string
  organizationCode: string
}

function qtyOf(row: DeliveryCompleteRow) {
  const value = Number(row.bucketQty)
  return Number.isFinite(value) ? value : 0
}

function toDateKey(value: unknown) {
  const s = value == null ? '' : String(value).trim()
  if (!s) return ''
  const iso = s.match(/^(\d{4}-\d{2}-\d{2})/)
  if (iso) return iso[1]
  return s.slice(0, 10)
}

function normFigure(value: unknown) {
  return String(value || '')
    .trim()
    .toUpperCase()
}

function normSrc(value: unknown) {
  return String(value || '')
    .trim()
    .toUpperCase()
}

function normOrg(code: unknown) {
  return code == null ? '' : String(code).trim()
}

function inDateRange(value: unknown, start: string, end: string) {
  const day = toDateKey(value)
  if (!day) return false
  if (start && day < start) return false
  if (end && day > end) return false
  return true
}

function ratePct(actual: number, denom: number) {
  if (!denom) return null
  return Math.round((actual / denom) * 10000) / 100
}

function formatAxisLabel(raw: string) {
  const day = toDateKey(raw)
  return day.length >= 10 ? `${day.slice(5, 7)}-${day.slice(8, 10)}` : raw
}

export function mapDeliveryCompleteRow(r: Record<string, unknown>): DeliveryCompleteRow {
  return {
    planningPeriodCode: r.planning_period_code,
    jitPeriodCode: r.jit_period_code,
    organizationCode: r.organization_code,
    material: r.material,
    materialCategoryLv1: r.material_category_lv1,
    materialCategoryLv2: r.material_category_lv2,
    materialCategoryLv3: r.material_category_lv3,
    bucketFromDate: r.bucket_from_date,
    bucketQty: r.bucket_qty,
    figureCode: normFigure(r.figure_code),
    sourceCode: normSrc(r.source_code),
  }
}

function scopedRows(rows: DeliveryCompleteRow[], filters: CommitAchieveFilters) {
  return (rows || []).filter((row) => {
    if (normFigure(row.figureCode) !== COMMIT_FIGURE_WEEK) return false
    if (filters.organizationCode && normOrg(row.organizationCode) !== filters.organizationCode) return false
    return inDateRange(row.bucketFromDate, filters.startDate, filters.endDate)
  })
}

type BucketQty = { actual: number; supplier: number; call: number }

function bucketKey(row: DeliveryCompleteRow) {
  return `${normOrg(row.organizationCode)}|${String(row.material || '').trim()}|${toDateKey(row.bucketFromDate)}`
}

function isTopDemoMaterial(row: DeliveryCompleteRow) {
  return String(row.material || '').includes('COMMIT-DEMO-TOP')
}

function mergeQty(rows: DeliveryCompleteRow[]) {
  const map = new Map<string, BucketQty>()
  rows.forEach((row) => {
    const key = bucketKey(row)
    const cur = map.get(key) || { actual: 0, supplier: 0, call: 0 }
    const src = normSrc(row.sourceCode)
    const q = qtyOf(row)
    if (src === COMMIT_SOURCE_ACTUAL) cur.actual += q
    else if (src === COMMIT_SOURCE_SUPPLIER) cur.supplier += q
    else if (src === COMMIT_SOURCE_CALL) cur.call += q
    map.set(key, cur)
  })
  return map
}

function totalsFromMap(map: Map<string, BucketQty>) {
  let actual = 0
  let denom = 0
  map.forEach((b) => {
    const d = Math.min(b.supplier, b.call)
    if (d <= 0) return
    actual += b.actual
    denom += d
  })
  return { actual, denom, rate: ratePct(actual, denom) }
}

function topLv1ByAchieveRate(rows: DeliveryCompleteRow[], limit = 4) {
  const lv1Names = new Set<string>()
  rows.forEach((r) => {
    const name = String(r.materialCategoryLv1 || '').trim()
    if (name) lv1Names.add(name)
  })
  const ranked = [...lv1Names]
    .map((name) => {
      const lv1Rows = rows.filter((r) => String(r.materialCategoryLv1 || '').trim() === name)
      return { name, value: totalsFromMap(mergeQty(lv1Rows)).rate }
    })
    .filter((x): x is { name: string; value: number } => x.value != null && Number.isFinite(x.value))
    .sort((a, b) => b.value - a.value)
  return ranked.slice(0, limit)
}

export function commitAchieveOrganizationOptions(rows: DeliveryCompleteRow[]) {
  const set = new Set<string>()
  ;(rows || []).forEach((row) => {
    const code = normOrg(row.organizationCode)
    if (code) set.add(code)
  })
  return [...set].sort()
}

export function commitAchieveBuildDashboard(rows: DeliveryCompleteRow[], filters: CommitAchieveFilters) {
  const scoped = scopedRows(rows, filters)
  const chartRows = scoped.filter((r) => !isTopDemoMaterial(r))
  const buckets = mergeQty(chartRows)

  const byDay = new Map<string, Map<string, BucketQty>>()
  chartRows.forEach((row) => {
    const day = toDateKey(row.bucketFromDate)
    if (!day) return
    const key = bucketKey(row)
    if (!byDay.has(day)) byDay.set(day, new Map())
    const dayMap = byDay.get(day)!
    const b = dayMap.get(key) || { actual: 0, supplier: 0, call: 0 }
    const src = normSrc(row.sourceCode)
    const q = qtyOf(row)
    if (src === COMMIT_SOURCE_ACTUAL) b.actual += q
    else if (src === COMMIT_SOURCE_SUPPLIER) b.supplier += q
    else if (src === COMMIT_SOURCE_CALL) b.call += q
    dayMap.set(key, b)
  })

  const dayRates: Array<{ day: string; rate: number | null }> = []
  byDay.forEach((dayMap, day) => {
    dayRates.push({ day, rate: totalsFromMap(dayMap).rate })
  })
  dayRates.sort((a, b) => a.day.localeCompare(b.day))

  const categories = dayRates.map((d) => formatAxisLabel(d.day))
  const barData = dayRates.map((d) => d.rate)
  const nonzeroWeeks = barData.filter((v): v is number => v != null && v > 0)
  const kpi =
    nonzeroWeeks.length > 0
      ? Math.round((nonzeroWeeks.reduce((a, b) => a + b, 0) / nonzeroWeeks.length) * 100) / 100
      : totalsFromMap(buckets).rate

  const top = topLv1ByAchieveRate(chartRows, 4)

  const vals = barData.filter((v): v is number => v != null && Number.isFinite(v))
  const peak = vals.length ? Math.max(...vals) : 0
  const chartMax = peak > 0 ? peak * 1.08 : undefined

  const hasChartPoints = dayRates.some((d) => d.rate != null && Number.isFinite(d.rate))
  return {
    empty: !scoped.length || (!hasChartPoints && !totalsFromMap(buckets).denom),
    kpi,
    meta: `${nonzeroWeeks.length}个周桶可计算`,
    top,
    weekBucketCount: dayRates.length,
    chart: {
      categories,
      data: barData,
      min: 0,
      max: chartMax,
    },
  }
}