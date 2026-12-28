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
import { mpoCallDefaultRange } from './mpoPrDateDefaults'
import { queryParamsFromSearch } from './queryParams'
import { waitForChartLayout } from './waitChartLayout'

const MODES = ['DUN-DAY', 'JIT'] as const

export function useCallRelease(opts: { trendEl: Ref<HTMLElement | null> }) {
  const q = new URLSearchParams(location.search)
  const p = queryParamsFromSearch(location.search)
  const dr = mpoCallDefaultRange()
  const startDate = ref(q.has('start_date') ? p.start_date : dr.start_date)
  const endDate = ref(q.has('end_date') ? p.end_date : dr.end_date)
  const organizationCode = ref(p.organization_code || '')
  const orgChoices = ref<string[]>([])
  const mode = ref<(typeof MODES)[number]>('DUN-DAY')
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
  const modeLoading = ref(false)
  const modeLoadLabel = ref('')

  let sets: Partial<Record<(typeof MODES)[number], CallModeSet>> = {}
  let loadedModes = new Set<(typeof MODES)[number]>()
  let scopeKey = ''
  let loadSeq = 0
  let trendChart: echarts.ECharts | null = null

  const modeButtons = MODES.map((item) => ({ mode: item, label: item }))
  const periodOptions = ref<string[]>([])

  function currentSet() {
    return sets[mode.value]
  }

  function buildScopeKey() {
    return `${startDate.value}|${endDate.value}|${organizationCode.value}`
  }

  function filterBody(forMode: (typeof MODES)[number]): Record<string, string> {
    const body: Record<string, string> = {
      start_date: startDate.value,
      end_date: endDate.value,
      source_code: forMode,
    }
    if (organizationCode.value) body.organization_code = organizationCode.value
    return body
  }

  function resetScopeCache() {
    sets = {}
    loadedModes = new Set()
    scopeKey = buildScopeKey()
  }

  function mergeOrgChoices(rows: Record<string, unknown>[]) {
    const extra = (rows || [])
      .map((row) => String((row as Record<string, unknown>).organization_code || '').trim())
      .filter(Boolean)
    if (extra.length) {
      orgChoices.value = [...new Set([...orgChoices.value, ...extra])].sort((a, b) => a.localeCompare(b))
    }
  }

  async function loadModeData(
    forMode: (typeof MODES)[number],
    seq: number,
  ): Promise<{ truncated: boolean } | null> {
    const { rows, truncated } = await api.runDataset(MpoDataConfig.datasets.call, {}, filterBody(forMode))
    if (seq !== loadSeq) return null
    mergeOrgChoices((rows || []) as Record<string, unknown>[])
    const partial = callSetsFromDetailRows(rows || [])
    sets[forMode] = partial[forMode]
    loadedModes.add(forMode)
    return { truncated: Boolean(truncated) }
  }

  /** 仅查询完成后：默认 DUN-DAY 无数据时自动切到有数据的模式，手动切换模式不调用 */
  function syncModeToAvailableData() {
    if (callModeHasPeriodData(sets[mode.value]) || callModeHasChartData(sets[mode.value])) return
    const alt: (typeof MODES)[number] = mode.value === 'DUN-DAY' ? 'JIT' : 'DUN-DAY'
    if (callModeHasPeriodData(sets[alt]) || callModeHasChartData(sets[alt])) mode.value = alt
  }

  function modeHasAnyData(m: (typeof MODES)[number]) {
    const s = sets[m]
    return callModeHasPeriodData(s) || callModeHasChartData(s)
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

  function beginModeSwitchLoad(forMode: (typeof MODES)[number]) {
    modeLoadLabel.value = forMode
    modeLoading.value = true
    beginChartLoad()
    trendChart?.clear()
    chartError.value = ''
    kpi.value = '—'
    meta.value = `${forMode} · 加载中…`
    statusHint.value = `正在加载 ${forMode} 数据` + scopeHint()
  }

  function endModeSwitchLoad() {
    modeLoading.value = false
    modeLoadLabel.value = ''
    endChartLoad()
  }

  function applyHead() {
    const set = currentSet()
    if (!set) {
      periodOptions.value = []
      return
    }
    const periods = callPeriodSelectOptions(set)
    periodOptions.value = periods
    if (!periods.length || !periods.includes(periodCode.value)) {
      periodCode.value = periods[0] || ''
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
    const spec = buildCallBoard(sets as Record<string, CallModeSet>, painting, periodCode.value)
    rules.value = spec.charts?.[0]?.rules || []
    const chartSlice = callResolveChart(set)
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
      statusHint.value = `已加载期次 ${callPeriodSelectOptions(set).length} 个 · ${painting} 折线无期次点` + scopeHint()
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
    const periodCount = set?.periodCategories?.length || 0
    statusHint.value = `已加载 ${periodCount} 个叫料期次 · ${painting}` + scopeHint()
  }

  /** 首屏仅查 DUN-DAY；无数据时再拉 JIT 并自动切换（与原先一次查全量行为一致） */
  async function loadInitialModes(seq: number) {
    let truncated = false
    const primary: (typeof MODES)[number] = 'DUN-DAY'
    const first = await loadModeData(primary, seq)
    if (first == null) return null
    truncated = truncated || first.truncated
    if (!callModeHasPeriodData(sets[primary]) && !callModeHasChartData(sets[primary])) {
      if (!loadedModes.has('JIT')) {
        const second = await loadModeData('JIT', seq)
        if (second == null) return null
        truncated = truncated || second.truncated
      }
      syncModeToAvailableData()
    }
    return { truncated }
  }

  async function loadBoard() {
    if (!startDate.value || !endDate.value) {
      statusHint.value = '请先选择开始与结束日期'
      return
    }
    const seq = ++loadSeq
    resetScopeCache()
    loading.value = true
    beginChartLoad()
    chartError.value = ''
    try {
      const active = mode.value
      let result: { truncated: boolean } | null
      if (active === 'DUN-DAY') {
        result = await loadInitialModes(seq)
      } else {
        const first = await loadModeData(active, seq)
        result = first == null ? null : { truncated: first.truncated }
      }
      if (seq !== loadSeq || result == null) return
      applyHead()
      await paint()
      if (seq === loadSeq && result.truncated) statusHint.value += ' · 结果被截断'
    } catch (error) {
      if (seq !== loadSeq) return
      sets = {}
      loadedModes = new Set()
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

  async function ensureModeLoaded(forMode: (typeof MODES)[number], seq: number) {
    if (buildScopeKey() !== scopeKey) resetScopeCache()
    if (loadedModes.has(forMode)) return true
    const res = await loadModeData(forMode, seq)
    return res != null
  }

  function setMode(next: (typeof MODES)[number]) {
    if (mode.value === next || modeLoading.value) return
    mode.value = next
    const seq = loadSeq
    if (!loadedModes.has(next)) {
      beginModeSwitchLoad(next)
      void (async () => {
        try {
          const ok = await ensureModeLoaded(next, seq)
          if (seq !== loadSeq || !ok) return
          applyHead()
          await paint()
        } catch (error) {
          if (seq !== loadSeq) return
          statusHint.value = '加载失败：' + (error instanceof Error ? error.message : String(error))
          chartError.value = statusHint.value
          empty.value = true
          disposeChart()
        } finally {
          if (seq === loadSeq) endModeSwitchLoad()
        }
      })()
      return
    }
    applyHead()
    void paint()
  }

  function onPeriodChange() {
    applyHead()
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
    modeLoading,
    modeLoadLabel,
    loadBoard,
    setMode,
    onPeriodChange,
  }
}
