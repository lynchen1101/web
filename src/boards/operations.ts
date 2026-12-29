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

export type DetailRow = {
  material: string
  supply_unit_code: string
  dimension?: string
  /** S&OP 维度无数据时数量列展示为「-」 */
  missing?: boolean
  /** S&OP 同组首行：物料/供应单元 rowspan */
  pairLead?: boolean
  /** S&OP 同组末行（本期） */
  pairTail?: boolean
  values: number[]
}

const sopPairKey = (material: string, supply: string) => `${material}\t${supply}`

function detailRowHasQty(row?: DetailRow) {
  return Boolean(row?.values.some(value => value !== 0))
}

export const TREND_ROWS = [
  { type: '上期S&OP', demand: '上期S&OP' },
  { type: '本期S&OP', demand: '本期S&OP' },
  { type: 'MDS', demand: 'MDS' },
  { type: 'MPS', demand: '主计划MPS' },
  { type: '加工计划', demand: '加工计划' },
  { type: '物料毛需求', demand: '毛需求' },
  { type: '物料净需求', demand: '净需求' },
] as const

/** 明细 Tab：S&OP 合并上/本期，走数据集 demand_type = S&OP */
export const DETAIL_TABS = [
  { type: 'S&OP', demand: 'S&OP' },
  { type: 'MDS', demand: 'MDS' },
  { type: 'MPS', demand: '主计划MPS' },
  { type: '加工计划', demand: '加工计划' },
  { type: '物料毛需求', demand: '毛需求' },
  { type: '物料净需求', demand: '净需求' },
] as const

const categories = (data: string[]) => ({ type: 'category', data })
const valueAxis = { type: 'value', splitLine: { lineStyle: { color: '#edf1f6' } } }
const legend = { type: 'scroll', left: 0, right: 0, top: 0 }

function spark(values: number[]) {
  const min = Math.min(...values)
  const range = Math.max(...values) - min || 1
  return values.map((v, i) => `${80 * i / Math.max(1, values.length - 1)},${28 - (v - min) / range * 24}`).join(' ')
}

function text(value: unknown) {
  return String(value ?? '').trim()
}

function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function monthStart(iso: string) {
  return `${iso.slice(0, 7)}-01`
}

function addMonths(iso: string, months: number) {
  const date = new Date(`${monthStart(iso)}T00:00:00Z`)
  date.setUTCMonth(date.getUTCMonth() + months)
  return date.toISOString().slice(0, 10)
}

export function periodStart(period: string) {
  const matched = period.trim().match(/^W-(\d{8})$/)
  if (!matched) return ''
  const raw = matched[1]
  return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`
}

export function periodBuckets(period: string) {
  const start = periodStart(period)
  const weeks: string[] = []
  if (!start) return { weeks, months: [] as string[], periods: [] as string[] }
  for (let i = 1; i <= 13; i++) {
    const from = addDays(start, (i - 1) * 7)
    const last = addDays(start, i * 7 - 1)
    if (from.slice(0, 7) !== last.slice(0, 7)) weeks.push(`W${i}A`, `W${i}B`)
    else weeks.push(`W${i}`)
  }
  const months = Array.from({ length: 15 }, (_, i) => `M${i + 1}`)
  return { weeks, months, periods: [...weeks, ...months] }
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
  const generated = periodBuckets(currentPeriod)
  const { weeks, months, periods } = generated.periods.length ? generated : bucketColumns(rows.map(row => row.bucket_title))
  const weeklyRows = TREND_ROWS.map(item => ({
    type: item.type,
    values: seriesOf(rows, item.demand, currentPeriod, periods),
  }))
  const byType = Object.fromEntries(weeklyRows.map(row => [row.type, row.values]))
  const gross = byType['物料毛需求']
  const net = byType['物料净需求']
  const sop = byType['本期S&OP']
  const mps = byType['MPS']
  const grossLast = seriesOf(rows, '毛需求', lastPeriod, periods)
  const netLast = seriesOf(rows, '净需求', lastPeriod, periods)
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

export function buildDetailRows(rows: Record<string, unknown>[], columns: string[]) {
  const grouped = new Map<string, DetailRow>()
  const order: string[] = []
  let total = 0
  for (const row of rows) {
    const material = text(row.material)
    const supply = text(row.supply_unit_code)
    if (!material) continue
    total = Number(row.total_count) || total
    const dimension = text(row.period_dimension)
    const key = dimension ? `${material}\t${supply}\t${dimension}` : `${material}\t${supply}`
    let item = grouped.get(key)
    if (!item) {
      item = {
        material,
        supply_unit_code: supply,
        ...(dimension ? { dimension } : {}),
        values: columns.map(() => 0),
      }
      grouped.set(key, item)
      order.push(key)
    }
    const index = columns.indexOf(text(row.bucket_title))
    if (index >= 0) item.values[index] += roundQty(row.bucket_qty)
  }
  return { rows: order.map(key => grouped.get(key)!).filter(Boolean), total }
}

/** S&OP 明细：分别拉本期 / 上期后按物料+供应单元合并，缺一侧则该行 missing */
export function buildSopDetailRows(
  currentRows: Record<string, unknown>[],
  lastRows: Record<string, unknown>[],
  columns: string[],
) {
  const tag = (rows: Record<string, unknown>[], dimension: string) =>
    rows.map(row => ({ ...row, period_dimension: dimension }))
  const current = buildDetailRows(tag(currentRows, '本期'), columns)
  const last = buildDetailRows(tag(lastRows, '上期'), columns)
  const byPair = (rows: DetailRow[]) => {
    const map = new Map<string, DetailRow>()
    for (const row of rows) map.set(sopPairKey(row.material, row.supply_unit_code), row)
    return map
  }
  const curByPair = byPair(current.rows)
  const lastByPair = byPair(last.rows)
  const pairOrder: string[] = []
  const seen = new Set<string>()
  const pushPair = (material: string, supply: string) => {
    const key = sopPairKey(material, supply)
    if (seen.has(key)) return
    seen.add(key)
    pairOrder.push(key)
  }
  for (const row of current.rows) pushPair(row.material, row.supply_unit_code)
  for (const row of last.rows) pushPair(row.material, row.supply_unit_code)

  const emptyRow = (material: string, supply: string, dimension: string): DetailRow => ({
    material,
    supply_unit_code: supply,
    dimension,
    missing: true,
    values: columns.map(() => 0),
  })

  const merged: DetailRow[] = []
  for (const key of pairOrder) {
    const curRow = curByPair.get(key)
    const lastRow = lastByPair.get(key)
    const hasCur = detailRowHasQty(curRow)
    const hasLast = detailRowHasQty(lastRow)
    if (!hasCur && !hasLast) continue
    const [material, supply_unit_code] = key.split('\t')
    const lastLine = hasLast ? { ...lastRow!, dimension: '上期' } : emptyRow(material, supply_unit_code, '上期')
    const curLine = hasCur ? { ...curRow!, dimension: '本期' } : emptyRow(material, supply_unit_code, '本期')
    lastLine.pairLead = true
    curLine.pairTail = true
    merged.push(lastLine, curLine)
  }
  return {
    rows: merged,
    total: Math.max(current.total, last.total),
  }
}

export function detailCellText(row: DetailRow, value: number) {
  if (row.missing) return '-'
  return numberTextRounded(value)
}

function assertHeaderRules() {
  const plain = bucketColumns(['W1', 'M1', 'D1'])
  if (plain.weeks.join() !== Array.from({ length: 13 }, (_, i) => `W${i + 1}`).join()) throw new Error('week headers')
  if (plain.months.join() !== Array.from({ length: 15 }, (_, i) => `M${i + 1}`).join()) throw new Error('month headers')
  const split = bucketColumns(['W5A', 'W5B', 'W5'])
  if (!split.weeks.includes('W5A') || !split.weeks.includes('W5B') || split.weeks.includes('W4A')) throw new Error('A/B headers')
  const generated = periodBuckets('W-20261221')
  if (periodStart('W-20261221') !== '2026-12-21') throw new Error('period start')
  if (!generated.weeks.includes('W2A') || !generated.weeks.includes('W2B') || generated.weeks.includes('W2')) throw new Error('cross month A/B')
  if (generated.months.join() !== Array.from({ length: 15 }, (_, i) => `M${i + 1}`).join()) throw new Error('generated months')
}
assertHeaderRules()
