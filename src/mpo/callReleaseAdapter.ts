export type CallDetailRow = {
  figure_code: string
  jit_period_code: string
  organization_code: string
  equal_mrp_total: number
  no_equal_mrp_total: number
}

export type CallModeSet = {
  kpi: string
  meta: string
  categories: string[]
  data: Array<number | null>
  periodTotals: Array<{ direct: number; total: number }>
  min: number
  max: number
}

function periodSortKey(code: string) {
  const m = String(code || '').match(/([0-9]{8})$/)
  return m ? m[1] : code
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

function mapRow(r: Record<string, unknown>): CallDetailRow {
  return {
    figure_code: String(r.figure_code || '').trim(),
    jit_period_code: String(r.jit_period_code || '').trim(),
    organization_code: String(r.organization_code || '').trim(),
    equal_mrp_total: Number(r.equal_mrp_total) || 0,
    no_equal_mrp_total: Number(r.no_equal_mrp_total) || 0,
  }
}

/** 按 figure + jit_period_code 汇总；释放率 = Σequal ÷ (Σequal + Σno_equal) */
export function callSetsFromDetailRows(rawRows: Record<string, unknown>[]): Record<string, CallModeSet> {
  const rows = (rawRows || []).map(mapRow).filter((r) => r.figure_code && r.jit_period_code)
  const sets: Record<string, CallModeSet> = {}
  ;['DUN-WEEK', 'DUN-DAY'].forEach((mode) => {
    const byPeriod = new Map<string, { equal: number; noEqual: number }>()
    rows
      .filter((r) => r.figure_code === mode)
      .forEach((r) => {
        const cur = byPeriod.get(r.jit_period_code) || { equal: 0, noEqual: 0 }
        cur.equal += r.equal_mrp_total
        cur.noEqual += r.no_equal_mrp_total
        byPeriod.set(r.jit_period_code, cur)
      })
    const periods = [...byPeriod.keys()].sort((a, b) => periodSortKey(a).localeCompare(periodSortKey(b)))
    const data = periods.map((p) => {
      const a = byPeriod.get(p)!
      const total = a.equal + a.noEqual
      if (!total) return null
      return Math.round((a.equal / total) * 10000) / 100
    })
    const bounds = chartBounds(data, 0, 5)
    const last = periods.length - 1
    const lastPeriod = last >= 0 ? periods[last] : ''
    const lastAgg = lastPeriod ? byPeriod.get(lastPeriod)! : { equal: 0, noEqual: 0 }
    const lastTotal = lastAgg.equal + lastAgg.noEqual
    const lastRate = last >= 0 ? data[last] : null
    sets[mode] = {
      kpi: fmtPctNum(lastRate, 2),
      meta:
        lastPeriod && lastTotal
          ? `${mode} · ${lastPeriod} · ${fmtInt(lastAgg.equal)} / ${fmtInt(lastTotal)}个料号直接释放`
          : `${mode} · —`,
      categories: periods,
      data,
      periodTotals: periods.map((p) => {
        const a = byPeriod.get(p)!
        return { direct: a.equal, total: a.equal + a.noEqual }
      }),
      min: bounds.min,
      max: bounds.max,
    }
  })
  return sets
}