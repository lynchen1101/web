import type { MpoGrainRow } from './mpoGrain'

/** 波动率纵轴上限：纳入该图全部点位，避免 LV2 大类线被 LV1 尺度裁切 */
export function waveChartYMax(...valueLists: Array<Array<number | null | undefined>>) {
  const nums = valueLists
    .flat()
    .filter((v): v is number => v != null && Number.isFinite(v))
  if (!nums.length) return 100
  return Math.min(100, Math.ceil(Math.max(...nums) + 5))
}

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
  const lastKpi =
    last?.metric_num != null && Number.isFinite(Number(last.metric_num)) ? Number(last.metric_num) : null
  // 顶栏 meta 为最新期次，大数字须为该期 LV1 波动率（非多期算术平均）
  const kpi = lastKpi ?? head?.metric_num ?? null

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