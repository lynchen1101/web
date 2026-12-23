import { mapPrReleaseGrainRows, type GrainRow } from './prReleaseAdapter'

function formatAxisLabel(raw: string) {
  const day = raw ? raw.slice(0, 10) : ''
  const time = raw.length >= 16 ? raw.slice(11, 16) : ''
  const monthDay = day.length >= 10 ? `${day.slice(5, 7)}-${day.slice(8, 10)}` : raw
  if (time && time !== '00:00') return `${monthDay} ${time}`
  return monthDay
}

/** SQL 已聚合 grain 行 → 看板视图（计算在库内完成） */
export function buildMrpAccuracyBoard(rows: GrainRow[], figureCode: string) {
  const list = rows.filter((r) => r.series_key === figureCode || r.grain === 'org_code')
  const top = list
    .filter((r) => r.grain === 'top')
    .sort((a, b) => a.sort_no - b.sort_no)
    .map((r) => ({ name: r.bucket_key, value: r.metric_num }))
  const trendPts = list.filter((r) => r.grain === 'line_point').sort((a, b) => a.sort_no - b.sort_no)
  const lv2Pts = list.filter((r) => r.grain === 'bar_h_point').sort((a, b) => a.sort_no - b.sort_no)

  let planSum = 0
  let actualSum = 0
  trendPts.forEach((r) => {
    const plan = Number(r.metric_num2)
    const rate = Number(r.metric_num)
    if (!plan || Number.isNaN(rate)) return
    planSum += plan
    actualSum += (plan * rate) / 100
  })
  const mean = (vals: number[]) => (vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null)
  const kpiVal = planSum ? (actualSum / planSum) * 100 : mean(trendPts.map((r) => Number(r.metric_num)))
  const trendMax = trendPts.reduce((m, r) => Math.max(m, Number(r.metric_num) || 0), 0)

  return {
    kpi: kpiVal,
    top,
    trend: {
      categories: trendPts.map((r) => formatAxisLabel(r.bucket_key || r.metric_text || '')),
      series: [{ name: '准确率', data: trendPts.map((r) => r.metric_num) }],
      min: 0,
      max: trendMax > 0 && trendMax <= 200 ? 200 : undefined,
      labelRotate: trendPts.length > 12 ? -45 : 0,
      dataZoom: trendPts.length > 16,
    },
    lv2: {
      categories: lv2Pts.map((r) => r.bucket_key),
      series: [{ name: '准确率', data: lv2Pts.map((r) => r.metric_num) }],
    },
    dimensionPointCount: trendPts.length,
    lv2Total: lv2Pts.length,
  }
}

export function mapMrpAccuracyGrainRows(rawRows: Record<string, unknown>[]) {
  return mapPrReleaseGrainRows(rawRows)
}

export function mrpAccuracyOrgCodesFromRows(rows: GrainRow[]) {
  return rows
    .filter((r) => r.grain === 'org_code')
    .sort((a, b) => a.sort_no - b.sort_no)
    .map((r) => r.bucket_key)
    .filter(Boolean)
}