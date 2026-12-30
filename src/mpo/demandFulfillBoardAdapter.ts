import { fulfillColor } from './demandFulfillAdapter'
import type { MpoGrainRow } from './mpoGrain'

export function buildDemandFulfillBoardFromGrain(rows: MpoGrainRow[]) {
  const head = rows.find((r) => r.grain === 'head')
  const table = rows
    .filter((r) => r.grain === 'table_row')
    .sort((a, b) => a.sort_no - b.sort_no)
  const months = rows
    .filter((r) => r.grain === 'month')
    .map((r) => r.series_key || r.bucket_key)
    .filter(Boolean)
    .sort()

  if (!table.length) {
    return { empty: true as const, hint: '当月无需求计划料号', months }
  }

  const monthKey = head?.bucket_key || ''
  const winStart = String(head?.attrs?.win_start || '')
  const winEnd = String(head?.attrs?.win_end || '')
  const median = head?.metric_text ? Number(head.metric_text) : null
  const monthLabel = monthKey.length >= 7 ? `${monthKey.slice(5, 7)}月` : monthKey

  const tableRows = table.map((r) => {
    const rate = Number(r.metric_num) || 0
    return {
      name: r.series_key,
      count: Number(r.metric_num2) || 0,
      rate,
      color: fulfillColor(rate),
    }
  })

  return {
    empty: false as const,
    monthKey,
    months,
    kpi: head?.metric_num ?? null,
    meta:
      `${monthLabel} · ${winStart}–${winEnd} · ${Number(head?.metric_num2) || 0}颗料号` +
      (median != null && !Number.isNaN(median) ? ` · 中位数 ${median.toFixed(2)}%` : ''),
    periodHint: winStart && winEnd ? `自然月 ${winStart}–${winEnd}` : '',
    chartMeta: `${tableRows.length} 个 L3 品类 · 固定前 4 类 + 其余升序`,
    tableRows,
  }
}
