import type { MpoGrainRow } from './mpoGrain'

export function buildWaveBoardFromGrain(rows: MpoGrainRow[]) {
  const line = rows
    .filter((r) => r.grain === 'line_point')
    .sort((a, b) =>
      (a.metric_text || a.bucket_key).localeCompare(b.metric_text || b.bucket_key),
    )
  const head = rows.find((r) => r.grain === 'head')
  const multi = rows.filter((r) => r.grain === 'multi_point')

  const periods = line.map((r) => r.bucket_key)
  const lv1 = line.map((r) => r.metric_num)
  const periodCount = Number(head?.metric_num2) || periods.length

  const seriesNames = [...new Set(multi.map((r) => r.series_key))].sort((a, b) => a.localeCompare(b, 'zh-CN'))
  const lv2Series = seriesNames.map((name) => ({
    name,
    data: periods.map((code) => {
      const hit = multi.find((r) => r.series_key === name && r.bucket_key === code)
      return hit?.metric_num ?? null
    }),
  }))

  const last = line[line.length - 1]
  const lastStart = last?.metric_text?.slice(0, 10) || ''
  const numericLv1 = lv1.filter((v): v is number => v != null && Number.isFinite(Number(v))).map(Number)
  const kpiFromLine =
    numericLv1.length > 0
      ? Math.round((numericLv1.reduce((a, b) => a + b, 0) / numericLv1.length) * 100) / 100
      : null
  const kpi = kpiFromLine ?? head?.metric_num ?? null

  return {
    empty: !line.length,
    periods,
    lv1,
    lv2Series,
    lv2Count: seriesNames.length,
    kpi,
    meta: last ? `${last.bucket_key} · ${lastStart} · 整体趋势` : '无期次',
    periodCount,
  }
}