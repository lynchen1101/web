import { numberTextRounded, roundQty, type Chart } from './assets'

export type BucketRow = {
  plan_type: string
  planning_period_code: string
  bucket_title: string
  bucket_qty: number
}

export type Top5Row = {
  material: string
  bucket_qty: number
}

const TREND_ROWS = [
  { type: '上期S&OP', plan: 'sop', period: 'last' },
  { type: '本期S&OP', plan: 'sop', period: 'current' },
  { type: 'MDS', plan: 'mds', period: 'current' },
  { type: 'MPS', plan: 'mps', period: 'current' },
  { type: '加工计划', plan: 'mfg', period: 'current' },
  { type: '物料毛需求', plan: 'gross', period: 'current' },
  { type: '物料净需求', plan: 'net', period: 'current' },
] as const

const categories = (data: string[]) => ({ type: 'category', data })
const valueAxis = { type: 'value', splitLine: { lineStyle: { color: '#edf1f6' } } }
const legend = { type: 'scroll', left: 0, right: 0, top: 0 }

function spark(values: number[]) {
  const min = Math.min(...values)
  const range = Math.max(...values) - min || 1
  return values.map((v, i) => `${80 * i / Math.max(1, values.length - 1)},${28 - (v - min) / range * 24}`).join(' ')
}

function num(value: unknown) {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function text(value: unknown) {
  return String(value ?? '').trim()
}

export function bucketColumns(titles: Iterable<string>) {
  const seen = new Set([...titles].map(title => title.trim()).filter(Boolean))
  const weeks: string[] = []
  for (let i = 1; i <= 13; i++) {
    const base = `W${i}`
    const abs = [...seen].filter(title => new RegExp(`^${base}[A-Z]+$`).test(title)).sort()
    if (abs.length) {
      if (seen.has(base)) weeks.push(base)
      weeks.push(...abs)
    } else {
      weeks.push(base)
    }
  }
  const months = Array.from({ length: 15 }, (_, i) => `M${i + 1}`)
  return { weeks, months, periods: [...weeks, ...months] }
}

function seriesOf(rows: BucketRow[], plan: string, period: string, columns: string[]) {
  const sums = new Map<string, number>()
  if (plan && period) {
    for (const row of rows) {
      if (row.plan_type !== plan || row.planning_period_code !== period) continue
      sums.set(row.bucket_title, (sums.get(row.bucket_title) ?? 0) + row.bucket_qty)
    }
  }
  return columns.map(key => sums.get(key) ?? 0)
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0)
}

export function buildOperations(
  bucketRows: Record<string, unknown>[],
  topRows: Record<string, unknown>[],
  currentPeriod: string,
  lastPeriod: string,
) {
  const rows: BucketRow[] = bucketRows.map(row => ({
    plan_type: text(row.plan_type),
    planning_period_code: text(row.planning_period_code),
    bucket_title: text(row.bucket_title),
    bucket_qty: roundQty(row.bucket_qty),
  }))
  const { weeks, months, periods } = bucketColumns(
    rows.filter(row => row.planning_period_code === currentPeriod).map(row => row.bucket_title),
  )
  const weeklyRows = TREND_ROWS.map(item => ({
    type: item.type,
    values: seriesOf(rows, item.plan, item.period === 'last' ? lastPeriod : currentPeriod, periods),
  }))
  const byType = Object.fromEntries(weeklyRows.map(row => [row.type, row.values]))
  const gross = byType['物料毛需求']
  const net = byType['物料净需求']
  const sop = byType['本期S&OP']
  const mps = byType['MPS']
  const grossLast = seriesOf(rows, 'gross', lastPeriod, periods)
  const netLast = seriesOf(rows, 'net', lastPeriod, periods)
  const grossTotal = sum(gross)
  const netTotal = sum(net)
  const sopTotal = sum(sop)
  const mpsTotal = sum(mps)
  const kpis = [
    { label: '毛需求', value: numberTextRounded(grossTotal), hint: '展望期合计', points: spark(gross) },
    { label: '净需求', value: numberTextRounded(netTotal), hint: grossTotal ? `占毛需求 ${(netTotal / grossTotal * 100).toFixed(1)}%` : '', points: spark(net) },
    { label: '主需求 S&OP', value: numberTextRounded(sopTotal), hint: '展望期合计', points: spark(sop) },
    { label: '主计划 MPS', value: numberTextRounded(mpsTotal), hint: `与主需求差额 ${numberTextRounded(mpsTotal - sopTotal)}`, points: spark(mps) },
  ]
  const weeklyChart: Chart = {
    title: '需求走势',
    height: 340,
    option: {
      legend,
      xAxis: { ...categories(periods), axisLabel: { interval: 0, rotate: 35 } },
      yAxis: { ...valueAxis, scale: true },
      grid: { left: 8, right: 16, top: 44, bottom: 24, containLabel: true },
      series: weeklyRows.map(row => ({ name: row.type, type: 'line', data: row.values, areaStyle: { opacity: 0.055 } })),
    },
  }
  const top = topRows.map(row => ({
    material: text(row.material),
    bucket_qty: roundQty(row.bucket_qty),
  })).filter(row => row.material)
  const charts: Chart[] = [
    {
      title: '毛需求构成 TOP5',
      option: {
        xAxis: { ...categories(top.map(row => row.material)), axisLabel: { interval: 0, rotate: 20 } },
        yAxis: valueAxis,
        series: [{ type: 'bar', data: top.map(row => row.bucket_qty), barMaxWidth: 42 }],
      },
    },
    {
      title: '毛需求 / 净需求：本期与上期走势',
      option: {
        legend,
        xAxis: { ...categories(periods), axisLabel: { interval: 0, rotate: 35 } },
        yAxis: valueAxis,
        series: [gross, grossLast, net, netLast].map((values, i) => ({
          name: ['毛需求本期', '毛需求上期', '净需求本期', '净需求上期'][i],
          type: 'line',
          smooth: true,
          data: values,
          lineStyle: { type: i % 2 ? 'dashed' : 'solid' },
        })),
      },
    },
  ]
  return { weeks, months, periods, charts, kpis, weeklyChart, weeklyRows }
}

function assertHeaderRules() {
  const plain = bucketColumns(['W1', 'M1', 'D1'])
  if (plain.weeks.join() !== Array.from({ length: 13 }, (_, i) => `W${i + 1}`).join()) throw new Error('week headers')
  if (plain.months.join() !== Array.from({ length: 15 }, (_, i) => `M${i + 1}`).join()) throw new Error('month headers')
  const split = bucketColumns(['W1B', 'W5A', 'W5B', 'W5'])
  if (!split.weeks.includes('W1B') || split.weeks.includes('W1') || !split.weeks.includes('W5A') || !split.weeks.includes('W5B') || split.weeks.includes('W4A')) throw new Error('A/B headers')
  const empty = seriesOf([], 'gross', 'W-1', ['W1', 'M1'])
  if (empty[0] !== 0 || empty[1] !== 0) throw new Error('missing bucket defaults to 0')
}
assertHeaderRules()
