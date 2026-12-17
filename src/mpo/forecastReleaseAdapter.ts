export const FORECAST_MODES = ['LV2', 'LV3'] as const
export type ForecastMode = (typeof FORECAST_MODES)[number]

export const FORECAST_RULES = [
  '是否直接释放（料号）：该料号在该期次下所有月份/分桶的「组织数量 = 调整后数量」均成立 → 是，任一不成立 → 否',
  '料号总数 = 该期次全量料号数；直接释放料号数 = 是否直接释放为「是」的料号数',
  '料号级直接释放率 = 直接释放料号数 ÷ 料号总数',
  '示例：W-20261116 直接释放料号 16,364 / 料号总数 16,571 = 98.75%',
]

export type ForecastAgg = {
  grain: 'lv1' | 'lv2' | 'lv3'
  periodCode: string
  dimKey: string
  dimLabel: string
  total: number
  direct: number
}

export type ForecastBar = {
  label: string
  rate: number | null
  direct: number
  total: number
}

export type ForecastPeriod = ForecastBar & { code: string }

/** 料号在该期次下每一个分桶组织数量都等于调整后数量，才算直接释放 */
export function materialIsDirect(buckets: Array<{ org: number; adj: number }>) {
  return buckets.length > 0 && buckets.every((b) => Number(b.org) === Number(b.adj))
}

export function releaseRate(direct: number, total: number): number | null {
  if (!total) return null
  return Math.round((direct / total) * 10000) / 100
}

function periodSortKey(code: string) {
  const m = String(code || '').match(/([0-9]{8})$/)
  return m ? m[1] : code
}

export function mapForecastRow(r: Record<string, unknown>): ForecastAgg {
  const grain = String(r.grain || '').trim()
  return {
    grain: grain === 'lv2' || grain === 'lv3' ? grain : 'lv1',
    periodCode: String(r.period_code || '').trim(),
    dimKey: String(r.dim_key || '').trim(),
    dimLabel: String(r.dim_label || r.dim_key || '').trim(),
    total: Number(r.total_cnt) || 0,
    direct: Number(r.direct_cnt) || 0,
  }
}

export function forecastPeriodCodes(rows: ForecastAgg[]) {
  return [...new Set(rows.filter((r) => r.grain === 'lv1' && r.periodCode).map((r) => r.periodCode))].sort((a, b) =>
    periodSortKey(a).localeCompare(periodSortKey(b)),
  )
}

export function buildForecastDashboard(rows: ForecastAgg[], period: string, mode: ForecastMode) {
  const periods: ForecastPeriod[] = forecastPeriodCodes(rows).map((code) => {
    const hit = rows.find((r) => r.grain === 'lv1' && r.periodCode === code)
    const direct = hit?.direct || 0
    const total = hit?.total || 0
    return { code, label: code, direct, total, rate: releaseRate(direct, total) }
  })
  const current = periods.find((p) => p.code === period) || periods[periods.length - 1]
  const grain = mode === 'LV3' ? 'lv3' : 'lv2'
  const bars: ForecastBar[] = rows
    .filter((r) => r.grain === grain && r.periodCode === current?.code)
    .map((r) => ({
      label: r.dimLabel || r.dimKey || '未分类',
      direct: r.direct,
      total: r.total,
      rate: releaseRate(r.direct, r.total),
    }))
    .sort((a, b) => {
      const ar = a.rate ?? Number.POSITIVE_INFINITY
      const br = b.rate ?? Number.POSITIVE_INFINITY
      if (ar !== br) return ar - br
      return a.label.localeCompare(b.label, 'zh-CN')
    })
  return {
    period: current?.code || '',
    kpi: current?.rate ?? null,
    direct: current?.direct || 0,
    total: current?.total || 0,
    periods,
    bars,
  }
}

export function forecastReleaseSelfCheck() {
  const errors: string[] = []
  if (releaseRate(16364, 16571) !== 98.75) errors.push(`示例释放率应为 98.75，实际 ${releaseRate(16364, 16571)}`)
  if (!materialIsDirect([{ org: 10, adj: 10 }, { org: 2, adj: 2 }])) errors.push('全部分桶相等应直接释放')
  if (materialIsDirect([{ org: 10, adj: 10 }, { org: 2, adj: 3 }])) errors.push('任一桶不等不应直接释放')
  if (materialIsDirect([])) errors.push('没有分桶不应算直接释放')
  const rows: ForecastAgg[] = [
    { grain: 'lv1', periodCode: 'P-20261116', dimKey: '', dimLabel: '', total: 16571, direct: 16364 },
    { grain: 'lv1', periodCode: 'P-20261109', dimKey: '', dimLabel: '', total: 10, direct: 5 },
    { grain: 'lv2', periodCode: 'P-20261116', dimKey: 'A', dimLabel: '计划员甲·1', total: 4, direct: 1 },
    { grain: 'lv2', periodCode: 'P-20261116', dimKey: 'B', dimLabel: '计划员乙·1', total: 4, direct: 3 },
    { grain: 'lv3', periodCode: 'P-20261116', dimKey: '1·结构件', dimLabel: '1·结构件', total: 8, direct: 2 },
    { grain: 'lv2', periodCode: 'P-20261109', dimKey: 'A', dimLabel: '计划员甲·1', total: 9, direct: 9 },
  ]
  const lv2 = buildForecastDashboard(rows, 'P-20261116', 'LV2')
  if (lv2.kpi !== 98.75 || lv2.direct !== 16364 || lv2.total !== 16571) errors.push('期次抬头未按料号数计算')
  if (lv2.bars.map((b) => b.label).join(',') !== '计划员甲·1,计划员乙·1') errors.push('LV2 未按释放率升序')
  if (lv2.periods.map((p) => p.code).join(',') !== 'P-20261109,P-20261116') errors.push('期次未按日期排序')
  const lv3 = buildForecastDashboard(rows, 'P-20261116', 'LV3')
  if (lv3.bars.length !== 1 || lv3.bars[0].label !== '1·结构件' || lv3.bars[0].rate !== 25) errors.push('LV3 未按组织品类汇总')
  const other = buildForecastDashboard(rows, 'P-20261109', 'LV2')
  if (other.direct !== 5 || other.bars[0]?.direct !== 9) errors.push('切换期次后柱状图未换成该期次')
  return errors
}
