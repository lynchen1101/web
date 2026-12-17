const UNNAMED_PLANNER_LABEL = '未指定计划员'

const EXCLUDED_PLANNERS = new Set(
  [
    'zixiang.wu',
    'xingxing.huang',
    'xiaohua.ao',
    'tommy.long',
    'meixia.liu',
    'lily.xiong',
    'johnny.huang',
    'hunter.cheung',
    'hongyi.fang',
    'duke.chen',
  ].map((s) => s.toLowerCase()),
)

type RawRow = Record<string, unknown>

export type PrBusinessRow = {
  planningPeriodCode: string
  organizationCode: string
  plannerCode: string
  totalPrCnt: number
  releasePrCnt: number
}

export type GrainRow = {
  grain: string
  series_key: string
  bucket_key: string
  sort_no: number
  metric_num: number | null
  metric_num2: number
  metric_text: string | null
  attrs: Record<string, unknown>
}

function mapRow(r: RawRow): PrBusinessRow {
  return {
    planningPeriodCode: String(r.planning_period_code || '').trim(),
    organizationCode: String(r.organization_code || '').trim(),
    plannerCode: String(r.planner_code || '').trim(),
    totalPrCnt: Number(r.total_pr_cnt) || 0,
    releasePrCnt: Number(r.release_pr_cnt) || 0,
  }
}

function periodSortKey(code: string) {
  const m = String(code || '').match(/([0-9]{8})$/)
  return m ? m[1] : code
}

function plannerLabel(code: string) {
  const c = String(code || '').trim()
  if (!c || c === '计划员为空') return UNNAMED_PLANNER_LABEL
  return c
}

function isExcluded(plannerCode: string) {
  const c = String(plannerCode || '')
    .trim()
    .toLowerCase()
  return Boolean(c && EXCLUDED_PLANNERS.has(c))
}

function ratePct(release: number, total: number) {
  if (!total) return null
  return Math.round((release / total) * 1000) / 10
}

function filterRows(rows: RawRow[]) {
  return (rows || []).map(mapRow).filter((r) => !isExcluded(r.plannerCode))
}

export function prReleaseToGrainRows(rawRows: RawRow[]): GrainRow[] {
  const rows = filterRows(rawRows)
  if (!rows.length) return []

  const byPeriod = new Map<string, { release: number; total: number }>()
  rows.forEach((r) => {
    const k = r.planningPeriodCode
    const cur = byPeriod.get(k) || { release: 0, total: 0 }
    cur.release += r.releasePrCnt
    cur.total += r.totalPrCnt
    byPeriod.set(k, cur)
  })

  const periods = [...byPeriod.keys()].sort((a, b) => periodSortKey(a).localeCompare(periodSortKey(b)))
  const out: GrainRow[] = []

  periods.forEach((period, i) => {
    const agg = byPeriod.get(period)!
    const pct = ratePct(agg.release, agg.total)
    if (pct == null) return
    out.push({
      grain: 'line_point',
      series_key: 'direct',
      bucket_key: period,
      sort_no: i,
      metric_num: pct,
      metric_num2: agg.total,
      metric_text: null,
      attrs: { release_pr_cnt: agg.release, total_pr_cnt: agg.total },
    })
  })

  const byPlanner = new Map<string, { release: number; total: number }>()
  rows.forEach((r) => {
    const name = plannerLabel(r.plannerCode)
    const cur = byPlanner.get(name) || { release: 0, total: 0 }
    cur.release += r.releasePrCnt
    cur.total += r.totalPrCnt
    byPlanner.set(name, cur)
  })

  const plannerRates = [...byPlanner.entries()]
    .map(([name, agg]) => ({
      name,
      pct: ratePct(agg.release, agg.total),
      release: agg.release,
      total: agg.total,
    }))
    .filter((p): p is typeof p & { pct: number } => p.pct != null)
    .sort((a, b) => b.pct - a.pct)

  // TOP3 · 区间：按所选日期区间内释放率取前三（与展示百分比一致），榜单不含「未指定计划员」
  const topInterval = plannerRates.filter((p) => p.name !== UNNAMED_PLANNER_LABEL).slice(0, 3)

  topInterval.forEach((p, i) => {
      out.push({
        grain: 'top',
        series_key: p.name,
        bucket_key: '',
        sort_no: i,
        metric_num: p.pct,
        metric_num2: p.total,
        metric_text: null,
        attrs: {},
      })
    })

  plannerRates.forEach((p, i) => {
    out.push({
      grain: 'bar_h_point',
      series_key: p.name,
      bucket_key: '',
      sort_no: i,
      metric_num: p.pct,
      metric_num2: p.total,
      metric_text: null,
      attrs: {},
    })
  })

  plannerRates.forEach((pl) => {
    periods.forEach((period, pi) => {
      const slice = rows.filter((r) => r.planningPeriodCode === period && plannerLabel(r.plannerCode) === pl.name)
      let release = 0
      let total = 0
      slice.forEach((r) => {
        release += r.releasePrCnt
        total += r.totalPrCnt
      })
      const pct = ratePct(release, total)
      if (pct == null) return
      out.push({
        grain: 'multi_point',
        series_key: pl.name,
        bucket_key: period,
        sort_no: pi,
        metric_num: pct,
        metric_num2: total,
        metric_text: null,
        attrs: {},
      })
    })
  })

  return out
}