import type { GrainRow } from './prReleaseAdapter'

type Grain = GrainRow & { attrs?: Record<string, unknown> }

function parseAttrs(r: Grain) {
  const raw = r.attrs
  if (raw == null) return {}
  if (typeof raw === 'object') return raw
  return {}
}

function norm(rows: Grain[]) {
  return (rows || []).map((r) => ({ ...r, attrs: parseAttrs(r) }))
}

function byGrain(rows: Grain[]) {
  const m: Record<string, Grain[]> = {}
  rows.forEach((r) => {
    const g = r.grain
    if (!m[g]) m[g] = []
    m[g].push(r)
  })
  return m
}

function sorted(list: Grain[]) {
  return list.slice().sort((a, b) => (a.sort_no || 0) - (b.sort_no || 0))
}

function fmtInt(n: number) {
  return Number(n).toLocaleString('en-US')
}

function fmtPctNum(n: number | null | undefined, digits: number) {
  if (n == null || Number.isNaN(n)) return '—'
  return Number(n).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }) + '%'
}

/** 释放率纵轴上限：最大值 × 1.08，不封顶 100% */
function releaseRateAxisMax(values: Array<number | null | undefined>) {
  const nums = values.map((x) => Number(x)).filter((x) => Number.isFinite(x))
  if (!nums.length) return undefined
  const peak = Math.max(...nums)
  if (peak <= 0) return undefined
  return Math.round(peak * 1.08 * 100) / 100
}

function weightedPct(rows: Grain[], rateKey: 'metric_num', weightKey: 'metric_num2') {
  let wSum = 0
  let s = 0
  rows.forEach((r) => {
    const w = Number(r[weightKey])
    const rate = Number(r[rateKey])
    if (!w || Number.isNaN(rate)) return
    s += rate * w
    wSum += w
  })
  if (!wSum) {
    const nums = rows.map((r) => Number(r[rateKey])).filter((x) => !Number.isNaN(x))
    return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null
  }
  return s / wSum
}

const rulesPr = [
  '期次释放率 = 该期次「不调整释放 PR 条数」÷ 该期次「建议 PR 总条数」',
  '区间总释放率 = Σ「不调整释放 PR 条数」÷ Σ「建议 PR 总条数」',
  '统计范围：所选日期区间内全球计划期次，可按组织筛选',
  '计划员为空保留并归入「未指定计划员」',
]

export type BoardChartDef = {
  type?: string
  horizontal?: boolean
  name?: string
  categories?: string[]
  data?: number[] | Array<{ value: number; count?: number }>
  min?: number
  max?: number
  scrollable?: boolean
  visibleRows?: number
  rowHeight?: number
  legendScroll?: boolean
  series?: Array<{ name: string; data: number[]; color?: string }>
  hideCategoryAxis?: boolean
  axisCounts?: number[]
  barMaxWidth?: number
  color?: string
  unit?: string
}

export type BoardSpec = {
  title: string
  kpi: string
  meta?: string
  hideStatus?: boolean
  topLabel?: string
  topStack?: boolean
  topDash?: boolean
  tops?: Array<{ name: string; value: number | null }>
  empty?: string
  charts?: Array<{
    title?: string
    sub?: string
    subLine?: boolean
    rules?: string[]
    rulesLabel?: string
    rulesTitle?: string
    rulesMeta?: string
    rulesLine?: boolean
    chartLabel?: string
    chartMeta?: string
    tools?: string
    chart?: BoardChartDef
    rows?: Array<{ name: string; count: number; rate: number; color: string }>
    table?: { headers: string[]; rows: [string, number][] }
  }>
}

export function buildPrBoard(rows: GrainRow[]): BoardSpec {
  const g = byGrain(norm(rows))
  const line = sorted(g.line_point || [])
  const weeks = line.map((r) => r.bucket_key)
  const trend = line.map((r) => Number(r.metric_num))
  const barRows = sorted(g.bar_h_point || []).sort((a, b) => Number(b.metric_num) - Number(a.metric_num))
  const barCount = barRows.length
  const seriesNames = barRows.map((r) => r.series_key)
  ;[...new Set((g.multi_point || []).map((r) => r.series_key))].forEach((name) => {
    if (!seriesNames.includes(name)) seriesNames.push(name)
  })
  const kpiVal = weightedPct(line, 'metric_num', 'metric_num2')
  const prTotal = line.reduce((s, r) => s + (Number(r.metric_num2) || 0), 0)
  const multi = g.multi_point || []
  const periodTrendMax = releaseRateAxisMax(trend)
  const plannerTrendMax = releaseRateAxisMax(multi.map((r) => Number(r.metric_num)))
  return {
    title: 'PR直接释放率',
    kpi: fmtPctNum(kpiVal, 1),
    hideStatus: true,
    meta: weeks.length + '个期次 · ' + fmtInt(prTotal) + '条建议 PR',
    topLabel: 'TOP3 计划员 · 区间',
    topStack: true,
    tops: sorted(g.top || []).map((r) => ({ name: r.series_key, value: r.metric_num })),
    charts: [
      {
        sub: '上：按期次趋势；中：按计划员释放率从高到低；下：各计划员释放率趋势',
        rules: rulesPr,
        chartLabel: 'BY计划期次',
        chart: { name: '直接释放率', categories: weeks, data: trend, min: 0, max: periodTrendMax },
      },
      {
        title: 'BY计划员 · 释放率从高到低',
        tools: '<span class="chart-meta">' + barCount + '位（释放率降序，可滚动）</span>',
        chart: {
          type: 'bar',
          horizontal: true,
          name: '释放率',
          categories: barRows.map((r) => r.series_key),
          data: barRows.map((r) => Number(r.metric_num)),
          min: 0,
          max: 100,
          scrollable: true,
          visibleRows: 11,
          rowHeight: 32,
        },
      },
      {
        title: 'BY计划员 · 释放率趋势',
        tools: '<span class="chart-meta">' + seriesNames.length + '位计划员（全部趋势）</span>',
        chart: {
          categories: weeks,
          min: 0,
          max: plannerTrendMax,
          legendScroll: true,
          series: seriesNames.map((name) => ({
            name,
            data: sorted((g.multi_point || []).filter((r) => r.series_key === name)).map((r) =>
              Number(r.metric_num),
            ),
          })),
        },
      },
    ],
  }
}