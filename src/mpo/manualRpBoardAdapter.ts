import type { MpoGrainRow } from './mpoGrain'

export type ManualRpMonthRow = {
  month: string
  lines: number
  docs: number
  qty: number
}

export function buildManualRpBoardFromGrain(rows: MpoGrainRow[]) {
  const head = rows.find((r) => r.grain === 'head')
  const monthly = rows
    .filter((r) => r.grain === 'month_stat')
    .sort((a, b) => a.sort_no - b.sort_no)
    .map(
      (r): ManualRpMonthRow => ({
        month: r.bucket_key,
        lines: Number(r.metric_num) || 0,
        docs: Number(r.metric_num2) || 0,
        qty: Number(r.metric_text) || 0,
      }),
    )

  const matCnt = Number(head?.attrs?.material_cnt) || 0
  const docTotal = Number(head?.metric_num2) || 0
  const lineTotal = Number(head?.metric_num) || 0
  const qtyTotal = Number(head?.metric_text) || 0
  const monthsActive = Number(head?.attrs?.months_active) || 0

  const daily = rows
    .filter((r) => r.grain === 'day_stat')
    .sort((a, b) => a.sort_no - b.sort_no)
  const barHeights = daily.map((r) => Number(r.metric_num) || 0)
  const rawMax = Math.max(0, ...barHeights)
  const chartMax = rawMax > 0 ? Math.ceil(rawMax * 1.08) : 10
  const dayCount = daily.length

  return {
    empty: !monthly.length && !lineTotal,
    kpiLines: lineTotal,
    meta: `${docTotal.toLocaleString('en-US')}张单据 · ${matCnt.toLocaleString('en-US')}个物料 · ${monthsActive}个月有申请 · 需求数量 ${qtyTotal.toLocaleString('en-US')}`,
    monthly,
    chart: {
      categories: daily.map((r) => r.bucket_key),
      data: barHeights,
      max: chartMax,
      dayCount,
    },
  }
}