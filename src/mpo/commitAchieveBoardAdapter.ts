import type { MpoGrainRow } from './mpoGrain'

function chartLabel(row: MpoGrainRow) {
  const full = row.metric_text?.slice(0, 10)
  if (full && full.length >= 10) return `${full.slice(5, 7)}-${full.slice(8, 10)}`
  return row.bucket_key || ''
}

export function buildCommitAchieveBoardFromGrain(rows: MpoGrainRow[]) {
  const head = rows.find((r) => r.grain === 'head')
  const bars = rows
    .filter((r) => r.grain === 'bar_point')
    .sort((a, b) => a.sort_no - b.sort_no)
  const tops = rows
    .filter((r) => r.grain === 'top')
    .sort((a, b) => a.sort_no - b.sort_no)
    .map((r) => ({ name: r.series_key, value: r.metric_num }))

  const vals = bars.map((r) => Number(r.metric_num)).filter((v) => Number.isFinite(v))
  const peak = vals.length ? Math.max(...vals) : 0
  const chartMax = peak > 0 ? peak * 1.08 : undefined
  const nonzeroWeeks = Number(head?.metric_num2) || vals.filter((v) => v > 0).length

  return {
    empty: !bars.length && !tops.length,
    kpi: head?.metric_num ?? null,
    meta: `${nonzeroWeeks}个周桶可计算`,
    top: tops,
    chart: {
      categories: bars.map(chartLabel),
      data: bars.map((r) => r.metric_num),
      min: 0,
      max: chartMax,
    },
  }
}