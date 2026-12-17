import type { BoardSpec } from './boardAssemblerPr'
import type { CallModeSet } from './callReleaseAdapter'

const CALL_RULES = [
  '模式：DUN-WEEK 与 DUN-DAY 分别统计，切换后按各自叫料期次计算，规则完全一致',
  '直接释放：料号在该叫料期次下所有分桶「原始需求量 = 调整后需求量」→ 是，任一不等 → 否',
  '料号总数 = 该期次全量料号数；直接释放料号数 = 是否直接释放为「是」的料号数',
  '料号级直接释放率 = 直接释放料号数 ÷ 料号总数',
]

function escHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
}

export function buildCallToolsHtml(mode: string, set: CallModeSet | undefined) {
  const n = set?.categories.length || 0
  const opts = (set?.categories || [])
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

export function buildCallBoard(sets: Record<string, CallModeSet>, mode = 'DUN-WEEK'): BoardSpec & { callSets: Record<string, CallModeSet> } {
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
  return {
    title: '叫料计划直接释放率',
    kpi: row.kpi,
    meta: row.meta,
    callSets: sets,
    charts: [
      {
        title: '叫料计划直接释放率',
        tools: buildCallToolsHtml(mode, row),
        rules: CALL_RULES,
        chart: {
          name: '直接释放率',
          categories: row.categories,
          data: row.data.map((v) => (v == null ? 0 : v)),
          min: row.min,
          max: row.max,
          color: '#3dd68c',
        },
      },
    ],
  }
}

export function callKpiMetaForPeriod(set: CallModeSet, periodCode: string) {
  const idx = set.categories.indexOf(periodCode)
  if (idx < 0) return { kpi: set.kpi, meta: set.meta }
  const rate = set.data[idx]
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