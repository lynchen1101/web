import { nextTick, onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import * as echarts from 'echarts'
import { api } from '../api'
import { buildCallBoard, callKpiMetaForPeriod } from './boardAssemblerCall'
import { chartOption } from './boardPanel'
import {
  callModeHasChartData,
  callModeHasPeriodData,
  callPeriodSelectOptions,
  callResolveChart,
  callSetsFromDetailRows,
  type CallModeSet,
} from './callReleaseAdapter'
import { MpoDataConfig } from './dataConfig'
import { mpoReportDefaultRange } from './mpoPrDateDefaults'
import { queryParamsFromSearch } from './queryParams'
import { waitForChartLayout } from './waitChartLayout'

const MODES = ['DUN-WEEK', 'DUN-DAY'] as const

export function useCallRelease(opts: { trendEl: Ref<HTMLElement | null> }) {
  const q = new URLSearchParams(location.search)
  const p = queryParamsFromSearch(location.search)
  const dr = mpoReportDefaultRange()
  const startDate = ref(q.has('start_date') ? p.start_date : dr.start_date)
  const endDate = ref(q.has('end_date') ? p.end_date : dr.end_date)
  const organizationCode = ref(p.organization_code || '')
  const orgChoices = ref<string[]>([])
  const mode = ref<(typeof MODES)[number]>('DUN-WEEK')
  const periodCode = ref('')
  const statusHint = ref('选择日期后查询叫料计划直接释放率')
  const empty = ref(false)
  const kpi = ref('—')
  const meta = ref('')
  const rules = ref<string[]>([])
  const chartError = ref('')
  const loading = ref(false)
  const refreshing = ref(false)
  const skeleton = ref(true)
  const chartsHaveData = ref(false)

  let sets: Record<string, CallModeSet> = {}
  let loadSeq = 0
  let trendChart: echarts.ECharts | null = null

  const modeButtons = MODES.map((item) => ({ mode: item, label: item }))
  const periodOptions = ref<string[]>([])

  function currentSet() {
    return sets[mode.value] ?? sets['DUN-WEEK'] ?? sets['DUN-DAY']
  }

  /** 仅查询完成后：默认 DUN-WEEK 无数据时自动切到有数据的模式，手动切换模式不调用 */
  function syncModeToAvailableData() {
    if (callModeHasPeriodData(sets[mode.value]) || callModeHasChartData(sets[mode.value])) return
    const alt: (typeof MODES)[number] = mode.value === 'DUN-WEEK' ? 'DUN-DAY' : 'DUN-WEEK'
    if (callModeHasPeriodData(sets[alt]) || callModeHasChartData(sets[alt])) mode.value = alt
  }

  function modeHasAnyData(m: (typeof MODES)[number]) {
    const s = sets[m]
    const period = m === mode.value ? periodCode.value : callPeriodSelectOptions(s).at(-1) || ''
    return callModeHasPeriodData(s) || callModeHasChartData(s, m, period)
  }

  function disposeChart() {
    trendChart?.dispose()
    trendChart = null
  }

  function beginChartLoad() {
    if (chartsHaveData.value) refreshing.value = true
    else skeleton.value = true
  }

  function endChartLoad() {
    refreshing.value = false
    skeleton.value = false
  }

  function applyHead() {
    const set = currentSet()
    const periods = callPeriodSelectOptions(set)
    periodOptions.value = periods
    if (!set) return
    if (!periods.length || !periods.includes(periodCode.value)) {
      periodCode.value = periods[periods.length - 1] || ''
    }
    const head = callKpiMetaForPeriod(set, periodCode.value)
    kpi.value = head.kpi
    meta.value = head.meta
  }

  function scopeHint() {
    return organizationCode.value ? ` · 组织 ${organizationCode.value}` : ' · 全部组织'
  }

  async function paint() {
    const painting = mode.value
    const set = currentSet()
    applyHead()
    const spec = buildCallBoard(sets, painting, periodCode.value)
    rules.value = spec.charts?.[0]?.rules || []
    const chartSlice = callResolveChart(set, painting, periodCode.value)
    const hasData = modeHasAnyData(painting)
    empty.value = !hasData
    if (!chartSlice.categories.length) {
      trendChart?.clear()
      chartsHaveData.value = false
      if (!hasData) {
        statusHint.value = `当前日期区间与组织下无 ${painting} 叫料释放率数据` + scopeHint()
        return
      }
      chartError.value = ''
      statusHint.value = `已加载期次 ${callPeriodSelectOptions(set).length} 个 · ${painting} 折线无日度点` + scopeHint()
      return
    }
    await nextTick()
    if (mode.value !== painting) return
    const el = opts.trendEl.value
    if (!(await waitForChartLayout(el)) || !el) {
      chartError.value = '图表容器未就绪，请重试查询'
      return
    }
    if (mode.value !== painting) return
    if (!trendChart || trendChart.getDom() !== el) {
      trendChart?.dispose()
      trendChart = echarts.init(el)
    }
    const chart = spec.charts?.[0]?.chart
    if (!chart) return
    trendChart.resize()
    trendChart.clear()
    trendChart.setOption(chartOption(chart), true)
    chartsHaveData.value = true
    chartError.value = ''
    const periodCount = set.periodCategories?.length || 0
    const chartPoints = chartSlice.categories.length
    const span = chartSlice.spanLabel ? ` · ${chartSlice.spanLabel}` : ''
    const pointLabel =
      painting === 'DUN-DAY'
        ? `期次 ${periodCode.value}${span} · ${chartPoints} 个日度点`
        : `${periodCount} 个叫料期次`
    statusHint.value = `已加载 ${pointLabel} · ${painting}` + scopeHint()
  }

  async function loadBoard() {
    if (!startDate.value || !endDate.value) {
      statusHint.value = '请先选择开始与结束日期'
      return
    }
    const seq = ++loadSeq
    loading.value = true
    beginChartLoad()
    chartError.value = ''
    try {
      const body: Record<string, string> = { start_date: startDate.value, end_date: endDate.value }
      if (organizationCode.value) body.organization_code = organizationCode.value
      const { rows, truncated } = await api.runDataset(MpoDataConfig.datasets.call, {}, body)
      if (seq !== loadSeq) return
      const extra = (rows || [])
        .map((row) => String((row as Record<string, unknown>).organization_code || '').trim())
        .filter(Boolean)
      if (extra.length) {
        orgChoices.value = [...new Set([...orgChoices.value, ...extra])].sort((a, b) => a.localeCompare(b))
      }
      sets = callSetsFromDetailRows(rows || [])
      syncModeToAvailableData()
      applyHead()
      await paint()
      if (seq === loadSeq && truncated) statusHint.value += ' · 结果被截断'
    } catch (error) {
      if (seq !== loadSeq) return
      sets = {}
      periodOptions.value = []
      periodCode.value = ''
      empty.value = true
      statusHint.value = '加载失败：' + (error instanceof Error ? error.message : String(error))
      chartError.value = statusHint.value
      disposeChart()
    } finally {
      if (seq === loadSeq) {
        endChartLoad()
        loading.value = false
      }
    }
  }

  function setMode(next: (typeof MODES)[number]) {
    if (mode.value === next) return
    mode.value = next
    applyHead()
    void paint()
  }

  function onPeriodChange() {
    applyHead()
    void paint()
  }

  async function loadOrgChoices() {
    const orgId = MpoDataConfig.datasets.call_orgs
    if (!orgId) return
    try {
      const { rows } = await api.runDataset(orgId, {})
      orgChoices.value = (rows || [])
        .map((row) => String((row as Record<string, unknown>).organization_code || '').trim())
        .filter(Boolean)
    } catch (error) {
      console.warn('组织列表加载失败', error)
    }
  }

  function onResize() {
    trendChart?.resize()
  }

  onMounted(() => {
    void loadOrgChoices()
    void loadBoard()
    window.addEventListener('resize', onResize)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('resize', onResize)
    disposeChart()
  })

  return {
    startDate,
    endDate,
    organizationCode,
    orgChoices,
    mode,
    modeButtons,
    periodCode,
    periodOptions,
    statusHint,
    empty,
    kpi,
    meta,
    rules,
    chartError,
    loading,
    refreshing,
    skeleton,
    chartsHaveData,
    loadBoard,
    setMode,
    onPeriodChange,
  }
}
