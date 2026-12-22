export const FORECAST_MODES = ['LV2', 'LV3'] as const
export type ForecastMode = (typeof FORECAST_MODES)[number]

export const FORECAST_RULES = [
  '是否直接释放（料号）：该料号在该期次下所有月份/分桶的「组织数量 = 调整后数量」均成立 → 是，任一不成立 → 否',
  '料号总数 = 该期次全量料号数；直接释放料号数 = 是否直接释放为「是」的料号数',
  '料号级直接释放率 = 直接释放料号数 ÷ 料号总数',
  '示例：W-20261116 直接释放料号 16,364 / 料号总数 16,571 = 98.75%',
]

export type ForecastLv1Row = {
  periodCode: string
  direct: number
  total: number
  rate: number | null
}

export type ForecastBarRow = {
  label: string
  direct: number
  total: number
  rate: number | null
}

export type ForecastPeriod = ForecastBarRow & { code: string }

/** 料号在该期次下每一个分桶组织数量都等于调整后数量，才算直接释放 */
export function materialIsDirect(buckets: Array<{ org: number; adj: number }>) {
  return buckets.length > 0 && buckets.every((b) => Number(b.org) === Number(b.adj))
}

export function releaseRate(direct: number, total: number): number | null {
  if (!total) return null
  return Math.round((direct / total) * 10000) / 100
}

function numRate(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

export function mapForecastLv1Row(r: Record<string, unknown>): ForecastLv1Row {
  const direct = Number(r.direct_cnt) || 0
  const total = Number(r.total_cnt) || 0
  return {
    periodCode: String(r.period_code || '').trim(),
    direct,
    total,
    rate: numRate(r.release_rate) ?? releaseRate(direct, total),
  }
}

export function mapForecastBarRow(r: Record<string, unknown>): ForecastBarRow {
  const direct = Number(r.direct_cnt) || 0
  const total = Number(r.total_cnt) || 0
  const label = String(r.dim_label || r.dim_key || '').trim() || '未分类'
  return {
    label,
    direct,
    total,
    rate: numRate(r.release_rate) ?? releaseRate(direct, total),
  }
}

/** 合并 LV1 期次与 SQL 已排序的柱状图行（仅拼 KPI / 默认期次） */
export function buildForecastDashboard(
  lv1: ForecastLv1Row[],
  bars: ForecastBarRow[],
  period: string,
) {
  const periods: ForecastPeriod[] = lv1
    .filter((r) => r.periodCode)
    .map((r) => ({
      code: r.periodCode,
      label: r.periodCode,
      direct: r.direct,
      total: r.total,
      rate: r.rate,
    }))
  const current =
    periods.find((p) => p.code === period) || periods[periods.length - 1]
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
  const lv1: ForecastLv1Row[] = [
    { periodCode: 'P-20261109', direct: 5, total: 10, rate: 50 },
    { periodCode: 'P-20261116', direct: 16364, total: 16571, rate: 98.75 },
  ]
  const barsLv2: ForecastBarRow[] = [
    { label: '甲', direct: 1, total: 4, rate: 25 },
    { label: '乙', direct: 3, total: 4, rate: 75 },
  ]
  const v = buildForecastDashboard(lv1, barsLv2, 'P-20261116')
  if (v.kpi !== 98.75 || v.direct !== 16364) errors.push('期次抬头应来自 LV1 SQL 行')
  if (v.periods[0]?.code !== 'P-20261109') errors.push('LV1 行顺序应由 SQL 决定')
  if (v.bars.length !== 2 || v.bars[0].label !== '甲') errors.push('柱图应沿用 SQL 排序')
  return errors
}