// 数据集 6 只接受 DUN-DAY、DUN-TIME；未指定图码时使用可用的 DUN-DAY。
const FIGURE_DEFAULT = 'DUN-DAY'
const SOURCE_PLAN = 'MRP_PLAN'
const FIXED_LV1 = ['结构件', '镜头模组', 'PCB', '一级料（电脑）']

export type JitOkRow = {
  planningPeriodCode: unknown
  organizationCode: unknown
  materialCategoryLv1: unknown
  materialCategoryLv2: unknown
  bucketFromDate: unknown
  bucketQty: unknown
  figureCode: unknown
  sourceCode: unknown
}

export type MrpAccuracyFilters = {
  startDate: string
  endDate: string
  organizationCode: string
  dimension: string
}

function qtyOf(row: JitOkRow) {
  const value = Number(row.bucketQty)
  return Number.isFinite(value) ? value : 0
}

function toDateKey(value: unknown) {
  return value ? String(value).slice(0, 10) : ''
}

function inDateRange(value: unknown, start: string, end: string) {
  const day = toDateKey(value)
  if (!day) return false
  if (start && day < start) return false
  if (end && day > end) return false
  return true
}

function accuracyRate(actual: number, plan: number) {
  if (!plan) return null
  return Math.round((actual / plan) * 10000) / 100
}

function normOrg(code: unknown) {
  return code == null ? '' : String(code).trim()
}

function scopedRows(rows: JitOkRow[], filters: MrpAccuracyFilters, figureCode: string) {
  return (rows || []).filter((row) => {
    if (String(row.figureCode || '').trim() !== figureCode) return false
    if (filters.organizationCode && normOrg(row.organizationCode) !== filters.organizationCode) return false
    // 开始/结束日期来自期次元数据（195），与明细 bucket_from_date 对齐过滤
    if (!filters.startDate && !filters.endDate) return true
    return inDateRange(row.bucketFromDate, filters.startDate, filters.endDate)
  })
}

function splitQty(rows: JitOkRow[], figureCode: string) {
  let actual = 0
  let plan = 0
  rows.forEach((row) => {
    if (String(row.figureCode || '').trim() !== figureCode) return
    const src = String(row.sourceCode || '').trim()
    if (src === SOURCE_PLAN) {
      plan += qtyOf(row)
    } else if (src === figureCode) {
      actual += qtyOf(row)
    }
  })
  return { actual, plan, rate: accuracyRate(actual, plan) }
}

export function mrpAccuracyOrganizationOptions(rows: JitOkRow[]) {
  const set = new Set<string>()
  ;(rows || []).forEach((row) => {
    const code = row.organizationCode == null ? '' : String(row.organizationCode).trim()
    if (code) set.add(code)
  })
  return [...set].sort()
}

export function mrpAccuracyUniquePeriodOptions(metaRows: Record<string, unknown>[]) {
  const byKey = new Map<string, { code: string; start: string; end: string }>()
  ;(metaRows || []).forEach((r) => {
    const code = String(r.planning_period_code || '').trim()
    if (!code) return
    const key = code.toLowerCase()
    const start = String(r.start_date || '')
    const end = String(r.end_date || '')
    const cur = byKey.get(key)
    if (!cur) {
      byKey.set(key, { code, start, end })
      return
    }
    if (start && (!cur.start || start < cur.start)) cur.start = start
    if (end && (!cur.end || end > cur.end)) cur.end = end
    if (code > cur.code) cur.code = code
  })
  return [...byKey.values()].sort((a, b) => b.code.localeCompare(a.code))
}

function groupRate(rows: JitOkRow[], figureCode: string, keyOf: (row: JitOkRow) => string) {
  const grouped = new Map<string, JitOkRow[]>()
  rows.forEach((row) => {
    const key = keyOf(row)
    if (!key) return
    const list = grouped.get(key) || []
    list.push(row)
    grouped.set(key, list)
  })
  const result: Array<{ name: string; rate: number | null }> = []
  grouped.forEach((list, name) => {
    const rate = splitQty(list, figureCode).rate
    if (rate !== null) result.push({ name, rate })
  })
  return result
}

function formatAxisLabel(raw: string) {
  const day = toDateKey(raw)
  const time = raw.length >= 16 ? raw.slice(11, 16) : ''
  const monthDay = day.length >= 10 ? `${day.slice(5, 7)}-${day.slice(8, 10)}` : raw
  if (time && time !== '00:00') return `${monthDay} ${time}`
  return monthDay
}

export function mrpAccuracyBuildDashboard(rows: JitOkRow[], filters: MrpAccuracyFilters) {
  const figure = filters.dimension || FIGURE_DEFAULT
  const scoped = scopedRows(rows, filters, figure)
  const kpi = splitQty(scoped, figure).rate
  const lv1Rate = new Map(
    groupRate(scoped, figure, (row) => String(row.materialCategoryLv1 || '')).map((item) => [item.name, item.rate]),
  )
  const top = FIXED_LV1.map((name) => ({ name, value: lv1Rate.get(name) ?? null }))

  const trendGroups = groupRate(scoped, figure, (row) => String(row.bucketFromDate || '')).sort((a, b) =>
    a.name.localeCompare(b.name),
  )
  const trendMax = trendGroups.reduce((max, item) => Math.max(max, item.rate ?? 0), 0)

  const topNames = new Set(FIXED_LV1)
  const rest = groupRate(scoped, figure, (row) => String(row.materialCategoryLv2 || ''))
    .filter((item) => !topNames.has(item.name))
    .sort((a, b) => (a.rate ?? 0) - (b.rate ?? 0))
  const fixedLv2 = FIXED_LV1.map((name) => ({ name, rate: lv1Rate.get(name) ?? null }))
  const lv2All = [...fixedLv2.filter((item) => item.rate !== null), ...rest]
  const lv2Items = lv2All.slice(0, 20)

  return {
    kpi,
    top,
    trend: {
      categories: trendGroups.map((item) => formatAxisLabel(item.name)),
      series: [{ name: '准确率', data: trendGroups.map((item) => item.rate) }],
      min: 0,
      max: trendMax > 0 && trendMax <= 200 ? 200 : undefined,
      labelRotate: trendGroups.length > 12 ? -45 : 0,
      dataZoom: trendGroups.length > 16,
    },
    lv2: {
      categories: lv2Items.map((item) => item.name),
      series: [{ name: '准确率', data: lv2Items.map((item) => item.rate) }],
    },
    dimensionPointCount: trendGroups.length,
    lv2Total: lv2All.length,
  }
}

export function mrpAccuracyMapApiRow(r: Record<string, unknown>): JitOkRow {
  return {
    planningPeriodCode: r.planning_period_code,
    organizationCode: r.organization_code,
    materialCategoryLv1: r.material_category_lv1,
    materialCategoryLv2: r.material_category_lv2,
    bucketFromDate: r.bucket_from_date,
    bucketQty: r.bucket_qty,
    figureCode: r.figure_code,
    sourceCode: r.source_code,
  }
}

export const MrpAccuracyFigureDefault = FIGURE_DEFAULT
