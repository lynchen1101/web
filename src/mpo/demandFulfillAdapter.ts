export type DemandFulfillRow = {
  planning_period_code: string
  organization_code: string
  material: string
  material_category_lv1: string
  material_category_lv2: string
  material_category_lv3: string
  week_start: string
  org_bucket_qty: number
  source_code: string
}

export const FULFILL_RULES = [
  '分子 = 该自然月 RECEIVE 合计',
  '分母 = 该自然月 MRP_ADJ 合计',
  '满足率 = min(分子 ÷ 分母, 100%)；L3/整体取各料号满足率的算术平均',
  '窗口按自然月：当月 1 日至当月最后一日',
  '预测与桶汇总字段：org_bucket_qty',
  '数据源：RECEIVE 取 themetis_data.mrp_material_receive_detail_t；MRP_ADJ 取 themetis_data.mrp_demand_plan_qty_adj_detail',
] as const

const FIXED_L3 = ['结构件', '镜头模组', 'PCB', '一级料（电脑）'] as const

export function fulfillNaturalMonth(monthKey: string) {
  const key = /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : fulfillRecentMonthKeys()[2]
  const [y, m] = key.split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  const pad = (n: number) => String(n).padStart(2, '0')
  return { key, start: `${key}-01`, end: `${key}-${pad(last)}` }
}

/** 当月及前 2 个自然月（共 3 个 month_key） */
export function fulfillRecentMonthKeys(refDate?: Date | string) {
  const now = refDate ? new Date(refDate) : new Date()
  const keys: string[] = []
  for (let i = 2; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }
  return keys
}

export function mapDemandFulfillRow(r: Record<string, unknown>): DemandFulfillRow {
  return {
    planning_period_code: String(r.planning_period_code ?? '').trim(),
    organization_code: String(r.organization_code ?? '').trim(),
    material: String(r.material ?? '').trim(),
    material_category_lv1: String(r.material_category_lv1 ?? '').trim(),
    material_category_lv2: String(r.material_category_lv2 ?? '').trim(),
    material_category_lv3: String(r.material_category_lv3 ?? '').trim(),
    week_start: String(r.week_start ?? '').slice(0, 10),
    org_bucket_qty: Number(r.org_bucket_qty ?? 0) || 0,
    source_code: String(r.source_code ?? '').trim().toUpperCase(),
  }
}

function cmpDate(a: string, b: string) {
  return a.localeCompare(b)
}

function periodStartYmd(code: string): string | null {
  const m = code.match(/(\d{8})$/i)
  if (!m) return null
  const s = m[1]
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`
}

function windowForMonthKey(monthKey: string) {
  return fulfillNaturalMonth(monthKey)
}

function l3Label(row: DemandFulfillRow) {
  return row.material_category_lv3 || row.material_category_lv2 || row.material_category_lv1 || '未分类'
}

function materialKey(row: DemandFulfillRow) {
  return `${row.organization_code}|${row.material}`
}

function qty(row: DemandFulfillRow) {
  return row.org_bucket_qty
}

/** RECEIVE: [windowStart, periodStart) */
function sumReceiveBefore(rows: DemandFulfillRow[], windowStart: string, periodStart: string) {
  let s = 0
  for (const b of rows) {
    if (b.source_code !== 'RECEIVE') continue
    const d = b.week_start
    if (!d || cmpDate(d, windowStart) < 0 || cmpDate(d, periodStart) >= 0) continue
    s += qty(b)
  }
  return s
}

/** MRP_ADJ: [periodStart, windowEnd] */
function sumAdjFrom(rows: DemandFulfillRow[], periodStart: string, windowEnd: string) {
  let s = 0
  for (const b of rows) {
    if (b.source_code !== 'MRP_ADJ') continue
    const d = b.week_start
    if (!d || cmpDate(d, periodStart) < 0 || cmpDate(d, windowEnd) > 0) continue
    s += qty(b)
  }
  return s
}

function forecastTotal(rows: DemandFulfillRow[], windowStart: string, windowEnd: string, periodStart: string) {
  return sumReceiveBefore(rows, windowStart, periodStart) + sumAdjFrom(rows, periodStart, windowEnd)
}

function receiveForPeriod(rows: DemandFulfillRow[], periodCode: string) {
  let s = 0
  const pc = periodCode.toLowerCase()
  for (const b of rows) {
    if (b.source_code !== 'RECEIVE') continue
    if (b.planning_period_code.toLowerCase() !== pc) continue
    s += qty(b)
  }
  return s
}

function mean(nums: number[]) {
  if (!nums.length) return null
  return nums.reduce((a, b) => a + b, 0) / nums.length
}

function median(nums: number[]) {
  if (!nums.length) return null
  const sorted = [...nums].sort((a, b) => a - b)
  const m = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[m]
  return (sorted[m - 1] + sorted[m]) / 2
}

export function fulfillColor(rate: number) {
  return rate >= 70 ? '#e6c14a' : rate >= 30 ? '#e07a3d' : '#d64545'
}

export function fulfillFetchSpan(monthKey: string) {
  const w = windowForMonthKey(monthKey)
  return { start_date: w.start, end_date: w.end }
}

export function buildDemandFulfillDashboard(
  rows: DemandFulfillRow[],
  filters: { monthKey: string; organizationCode?: string },
) {
  const org = (filters.organizationCode || '').trim()
  const window = windowForMonthKey(filters.monthKey)
  const scoped = rows.filter((r) => r.planning_period_code && r.material && r.week_start && (!org || r.organization_code === org))

  const periodCodes = new Map<string, string>()
  for (const r of scoped) {
    const ps = periodStartYmd(r.planning_period_code)
    if (!ps) continue
    if (cmpDate(ps, window.start) < 0 || cmpDate(ps, window.end) > 0) continue
    const key = r.planning_period_code.toLowerCase()
    if (!periodCodes.has(key) || ps < (periodCodes.get(key) || '')) {
      periodCodes.set(key, r.planning_period_code)
    }
  }

  const periods = [...periodCodes.entries()]
    .map(([key, code]) => ({ key, code, start: periodStartYmd(code) || '' }))
    .filter((p) => p.start)
    .sort((a, b) => cmpDate(a.start, b.start))

  if (periods.length < 1) {
    return { empty: true as const, monthKey: window.key, window }
  }

  const first = periods[0]
  const last = periods[periods.length - 1]
  const firstStart = first.start

  const byMaterial = new Map<string, { rows: DemandFulfillRow[]; l3: string }>()
  for (const r of scoped) {
    const mk = materialKey(r)
    let cur = byMaterial.get(mk)
    if (!cur) {
      cur = { rows: [], l3: l3Label(r) }
      byMaterial.set(mk, cur)
    }
    cur.rows.push(r)
    if (cur.l3 === '未分类' && l3Label(r) !== '未分类') cur.l3 = l3Label(r)
  }

  const materialRates: Array<{ l3: string; rate: number }> = []
  for (const { rows: matRows, l3 } of byMaterial.values()) {
    const denom = forecastTotal(matRows, window.start, window.end, firstStart)
    if (denom <= 0) continue
    const numer = receiveForPeriod(matRows, last.code)
    const raw = (numer / denom) * 100
    const rate = Math.round(Math.min(raw, 100) * 100) / 100
    materialRates.push({ l3, rate })
  }

  if (!materialRates.length) {
    return {
      empty: true as const,
      monthKey: window.key,
      window,
      hint: '当月无需求计划料号',
    }
  }

  const overall = mean(materialRates.map((m) => m.rate))
  const med = median(materialRates.map((m) => m.rate))

  const l3Buckets = new Map<string, number[]>()
  for (const { l3, rate } of materialRates) {
    const list = l3Buckets.get(l3) || []
    list.push(rate)
    l3Buckets.set(l3, list)
  }

  const l3Rows: Array<{ name: string; count: number; rate: number; color: string }> = []
  l3Buckets.forEach((rates, name) => {
    const avg = mean(rates)
    if (avg == null) return
    l3Rows.push({
      name,
      count: rates.length,
      rate: Math.round(avg * 100) / 100,
      color: fulfillColor(avg),
    })
  })

  const fixedSet = new Set<string>(FIXED_L3)
  const fixedPart = FIXED_L3.map((name) => l3Rows.find((r) => r.name === name)).filter(Boolean) as typeof l3Rows
  const rest = l3Rows.filter((r) => !fixedSet.has(r.name as (typeof FIXED_L3)[number])).sort((a, b) => a.rate - b.rate)
  const tableRows = [...fixedPart, ...rest]

  const monthLabel = window.key.slice(5, 7) + '月'
  return {
    empty: false as const,
    monthKey: window.key,
    window,
    kpi: overall == null ? null : Math.round(overall * 100) / 100,
    meta:
      `${monthLabel} · ${window.start}–${window.end} · ${materialRates.length}颗料号` +
      (med != null ? ` · 中位数 ${med.toFixed(2)}%` : ''),
    periodHint: `首期 ${first.code} / 末期 ${last.code}`,
    chartMeta: `${tableRows.length} 个 L3 品类 · 固定前 4 类 + 其余升序`,
    tableRows,
    partTotal: materialRates.length,
  }
}

export function monthKeysWithCandidatePeriods(rows: DemandFulfillRow[]): string[] {
  const hits = new Set<string>()
  for (const r of rows) {
    const d = r.week_start
    if (d && d.length >= 7) hits.add(d.slice(0, 7))
  }
  return [...hits].sort()
}