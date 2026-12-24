import type { BoardSpec } from './boardAssemblerPr'
import { callPeriodSelectOptions, callResolveChart, type CallModeSet } from './callReleaseAdapter'

const CALL_RULES = [
  '期次维度：统一按 jit_period_code（叫料期次），不使用 planning_period_code',
  'DUN-WEEK 折线横轴为各 jit_period_code；DUN-DAY 选定 jit_period_code 后折线为期内日度点',
  '直接释放：料号在该 jit_period_code 下所有分桶「原始需求量 = 调整后需求量」→ 是，任一不等 → 否',
  '料号总数 = 该 jit_period_code 全量料号数；直接释放率 = 直接释放料号数 ÷ 料号总数',
]

function escHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
}

export function buildCallToolsHtml(mode: string, set: CallModeSet | undefined) {
  const periodList = callPeriodSelectOptions(set)
  const n = periodList.length
  const opts = periodList
    .map((c, i) => {
      const selected = i === n - 1 ? ' selected' : ''
      return `<option value="${escHtml(c)}"${selected}>${escHtml(c)}</option>`
    })
    .join('')
  return (
    '<div class="modes" data-call-modes>' +
    `<button type="button" class="${mode === 'DUN-WEEK' ? 'on' : ''}" data-mode="DUN-WEEK">DUN-WEEK</button>` +
    `<button type="button" class="${mode === 'DUN-DAY' ? 'on' : ''}" data-mode="DUN-DAY">DUN-DAY</button>` +
    `<span class="chart-meta">${n}个叫料期次</span>` +
    '<select aria-label="叫料期次" data-call-period>' +
    opts +
    '</select></div>'
  )
}

export function buildCallBoard(
  sets: Record<string, CallModeSet>,
  mode: 'DUN-WEEK' | 'DUN-DAY' = 'DUN-WEEK',
  periodCode = '',
): BoardSpec & { callSets: Record<string, CallModeSet> } {
  const row = sets[mode] || sets['DUN-WEEK'] || Object.values(sets)[0]
  if (!row) {
    return {
      title: '叫料计划直接释放率',
      kpi: '—',
      meta: '',
      empty: '当前日期区间与组织下无叫料释放率数据',
      callSets: sets,
    }
  }
  const period =
    periodCode && row.periodCategories.includes(periodCode)
      ? periodCode
      : row.periodCategories[row.periodCategories.length - 1] || ''
  const slice = callResolveChart(row, mode, period)
  const head = callKpiMetaForPeriod(row, period)
  return {
    title: '叫料计划直接释放率',
    kpi: head.kpi,
    meta: head.meta,
    callSets: sets,
    charts: [
      {
        title: '叫料计划直接释放率',
        tools: buildCallToolsHtml(mode, row),
        rules: CALL_RULES,
        chart: {
          name: '直接释放率',
          categories: slice.categories,
          data: slice.data.map((v) => (v == null ? 0 : v)),
          min: slice.min,
          max: slice.max,
          color: '#3dd68c',
        },
      },
    ],
  }
}

export function callKpiMetaForPeriod(set: CallModeSet, periodCode: string) {
  const periods = callPeriodSelectOptions(set)
  const idx = periods.indexOf(periodCode)
  if (idx < 0) return { kpi: set.kpi, meta: set.meta }
  const periodRates = periods.map((p, i) => {
    const tot = set.periodTotals[i]
    if (!tot?.total) return null
    return Math.round((tot.direct / tot.total) * 10000) / 100
  })
  const rate = periodRates[idx]
  const tot = set.periodTotals[idx]
  if (!tot || !tot.total) {
    return { kpi: '—', meta: `${set.meta.split(' · ')[0] || ''} · ${periodCode} · —` }
  }
  const mode = set.meta.split(' · ')[0] || ''
  const pct =
    rate == null
      ? '—'
      : Number(rate).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'
  return {
    kpi: pct,
    meta: `${mode} · ${periodCode} · ${tot.direct.toLocaleString('en-US')} / ${tot.total.toLocaleString('en-US')}个料号直接释放`,
  }
}