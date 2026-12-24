export type CallAggRow = {
  grain: 'period' | 'day'
  source_code: string
  bucket_key: string
  jit_period_code: string
  period_start_date: string
  period_end_date: string
  direct_cnt: number
  total_cnt: number
  release_rate_pct: number | null
}

export type CallModeSet = {
  kpi: string
  meta: string
  /** 折线图横轴（DUN-WEEK；DUN-DAY 为默认期次，实际绘制止用 callResolveChart） */
  categories: string[]
  data: Array<number | null>
  periodCategories: string[]
  periodTotals: Array<{ direct: number; total: number }>
  /** 期次起止（bucket_from_date min/max） */
  periodSpanByCode: Record<string, { start: string; end: string }>
  /** DUN-DAY 日度明细，按 jit_period_code 过滤折线 */
  dayRows: CallAggRow[]
  min: number
  max: number
}

export type CallChartSlice = {
  categories: string[]
  data: Array<number | null>
  min: number
  max: number
  spanLabel: string
}

/** 期次下拉：仅 jit_period_code（与 bucket_key 在 period 粒度下相同），按后缀日期排序 */
export function callPeriodSelectOptions(set?: CallModeSet): string[] {
  if (!set?.periodCategories?.length) return []
  return set.periodCategories
}

export function callModeHasChartData(set?: CallModeSet, mode?: string, periodCode?: string): boolean {
  if (!set) return false
  if (mode === 'DUN-DAY' && periodCode) {
    return set.dayRows.some((r) => r.jit_period_code === periodCode)
  }
  return Boolean(set.categories?.length)
}

export function callModeHasPeriodData(set?: CallModeSet): boolean {
  return callPeriodSelectOptions(set).length > 0
}

function periodSortKey(code: string) {
  const m = String(code || '').match(/([0-9]{8})$/)
  return m ? m[1] : code
}

function sortPeriodKeys(keys: string[]) {
  return [...keys].sort((a, b) => periodSortKey(a).localeCompare(periodSortKey(b)))
}

function sortDayKeys(keys: string[]) {
  return [...keys].sort((a, b) => a.localeCompare(b))
}

function dateKey(raw: unknown) {
  const t = String(raw ?? '').trim()
  if (!t) return ''
  const m = t.match(/^(\d{4}-\d{2}-\d{2})/)
  return m ? m[1] : t.slice(0, 10)
}

function fmtPctNum(n: number | null | undefined, digits: number) {
  if (n == null || Number.isNaN(n)) return '—'
  return Number(n).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }) + '%'
}

function fmtInt(n: number) {
  return Number(n).toLocaleString('en-US')
}

function chartBounds(data: Array<number | null>, floor: number, pad: number) {
  const v = data.filter((x): x is number => x != null && !Number.isNaN(x))
  if (!v.length) return { min: floor, max: 100 }
  let min = Math.min(...v)
  let max = Math.max(...v)
  min = Math.max(floor, Math.floor(min - pad))
  max = Math.ceil(max + pad)
  return { min, max }
}

function mapAggRow(r: Record<string, unknown>): CallAggRow | null {
  const grain = String(r.grain || '').trim()
  if (grain !== 'period' && grain !== 'day') return null
  const source_code = String(r.source_code || '').trim()
  if (source_code !== 'DUN-WEEK' && source_code !== 'DUN-DAY') return null
  const bucket_key = String(r.bucket_key || '').trim()
  if (!bucket_key) return null
  const jit_period_code = String(r.jit_period_code || bucket_key).trim()
  const direct_cnt = Number(r.direct_cnt) || 0
  const total_cnt = Number(r.total_cnt) || 0
  const rawRate = r.release_rate_pct
  const release_rate_pct =
    rawRate == null || rawRate === ''
      ? total_cnt > 0
        ? Math.round((direct_cnt / total_cnt) * 10000) / 100
        : null
      : Number(rawRate)
  return {
    grain,
    source_code,
    bucket_key,
    jit_period_code,
    period_start_date: dateKey(r.period_start_date),
    period_end_date: dateKey(r.period_end_date),
    direct_cnt,
    total_cnt,
    release_rate_pct,
  }
}

/** 按所选期次解析折线：DUN-DAY 仅该期次 bucket_from_date 区间内日度点 */
export function callResolveChart(
  set: CallModeSet | undefined,
  mode: 'DUN-WEEK' | 'DUN-DAY',
  periodCode: string,
): CallChartSlice {
  if (!set) return { categories: [], data: [], min: 0, max: 100, spanLabel: '' }
  if (mode === 'DUN-WEEK') {
    const periods = set.periodCategories
    const data = periods.map((_, i) => {
      const tot = set.periodTotals[i]
      if (!tot?.total) return null
      return Math.round((tot.direct / tot.total) * 10000) / 100
    })
    const bounds = chartBounds(data, 0, 5)
    const span = set.periodSpanByCode[periodCode]
    const spanLabel = span?.start && span?.end ? `${span.start} ~ ${span.end}` : ''
    return {
      categories: periods,
      data,
      min: bounds.min,
      max: bounds.max,
      spanLabel,
    }
  }
  const span = set.periodSpanByCode[periodCode]
  let days = set.dayRows.filter((r) => r.jit_period_code === periodCode)
  if (span?.start && span?.end) {
    days = days.filter((r) => r.bucket_key >= span.start && r.bucket_key <= span.end)
  }
  const keys = sortDayKeys(days.map((r) => r.bucket_key))
  const byKey = new Map(days.map((r) => [r.bucket_key, r]))
  const data = keys.map((k) => {
    const row = byKey.get(k)
    if (!row?.total_cnt) return null
    return row.release_rate_pct
  })
  const bounds = chartBounds(data, 0, 5)
  const start = keys[0] || span?.start || ''
  const end = keys[keys.length - 1] || span?.end || ''
  const spanLabel = start && end ? `${start} ~ ${end}` : span?.start && span?.end ? `${span.start} ~ ${span.end}` : ''
  return {
    categories: keys,
    data,
    min: bounds.min,
    max: bounds.max,
    spanLabel,
  }
}

function buildModeSet(mode: 'DUN-WEEK' | 'DUN-DAY', periodRows: CallAggRow[], dayRows: CallAggRow[]): CallModeSet {
  const periodByKey = new Map(periodRows.map((r) => [r.jit_period_code || r.bucket_key, r]))
  const periods = sortPeriodKeys([...periodByKey.keys()])

  const periodSpanByCode: Record<string, { start: string; end: string }> = {}
  periodRows.forEach((r) => {
    const code = r.jit_period_code || r.bucket_key
    const start = r.period_start_date
    const end = r.period_end_date
    if (start && end) periodSpanByCode[code] = { start, end }
  })
  dayRows.forEach((r) => {
    const code = r.jit_period_code
    if (!code) return
    const cur = periodSpanByCode[code]
    const d = r.bucket_key
    if (!cur) {
      periodSpanByCode[code] = { start: d, end: d }
      return
    }
    if (d < cur.start) cur.start = d
    if (d > cur.end) cur.end = d
  })

  const lastPeriod = periods[periods.length - 1] || ''
  const periodTotals = periods.map((p) => {
    const row = periodByKey.get(p)
    return { direct: row?.direct_cnt ?? 0, total: row?.total_cnt ?? 0 }
  })

  const draft: CallModeSet = {
    kpi: '—',
    meta: `${mode} · —`,
    categories: [],
    data: [],
    periodCategories: periods,
    periodTotals,
    periodSpanByCode,
    dayRows: mode === 'DUN-DAY' ? dayRows : [],
    min: 0,
    max: 100,
  }

  const chartSlice =
    mode === 'DUN-WEEK'
      ? (() => {
          const data = periods.map((p) => periodByKey.get(p)?.release_rate_pct ?? null)
          const bounds = chartBounds(data, 0, 5)
          return { categories: periods, data, min: bounds.min, max: bounds.max, spanLabel: '' }
        })()
      : callResolveChart(draft, 'DUN-DAY', lastPeriod)

  const lastRow = lastPeriod ? periodByKey.get(lastPeriod) : undefined
  const lastRate = lastRow?.release_rate_pct ?? null

  return {
    ...draft,
    kpi: fmtPctNum(lastRate, 2),
    meta:
      lastRow && lastRow.total_cnt
        ? `${mode} · ${lastPeriod} · ${fmtInt(lastRow.direct_cnt)} / ${fmtInt(lastRow.total_cnt)}个料号直接释放`
        : `${mode} · —`,
    categories: chartSlice.categories,
    data: chartSlice.data,
    min: chartSlice.min,
    max: chartSlice.max,
  }
}

/** 数据集 SQL 已聚合：grain=period 期次、grain=day 为 DUN-DAY 按期次+日 */
export function callSetsFromDetailRows(rawRows: Record<string, unknown>[]): Record<string, CallModeSet> {
  const rows = (rawRows || []).map(mapAggRow).filter((r): r is CallAggRow => r != null)
  const sets: Record<string, CallModeSet> = {}
  ;(['DUN-WEEK', 'DUN-DAY'] as const).forEach((mode) => {
    const periodRows = rows.filter((r) => r.source_code === mode && r.grain === 'period')
    const dayRows = rows.filter((r) => r.source_code === mode && r.grain === 'day')
    sets[mode] = buildModeSet(mode, periodRows, dayRows)
  })
  return sets
}