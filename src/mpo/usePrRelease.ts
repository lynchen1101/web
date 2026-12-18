import { nextTick, onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import * as echarts from 'echarts'
import { api } from '../api'
import { buildPrBoard, type BoardChartDef } from './boardAssemblerPr'
import { chartOption } from './boardPanel'
import { MpoDataConfig } from './dataConfig'
import { mpoPrDefaultRange } from './mpoPrDateDefaults'
import { prReleaseToGrainRows } from './prReleaseAdapter'
import { queryParamsFromSearch } from './queryParams'
import { waitForChartLayout } from './waitChartLayout'

export function usePrRelease(opts: {
  periodEl: Ref<HTMLElement | null>
  barEl: Ref<HTMLElement | null>
  plannerEl: Ref<HTMLElement | null>
  barScroll: Ref<HTMLElement | null>
}) {
  const q = new URLSearchParams(location.search)
  const p = queryParamsFromSearch(location.search)
  const dr = mpoPrDefaultRange()
  const startDate = ref(q.has('start_date') ? p.start_date : dr.start_date)
  const endDate = ref(q.has('end_date') ? p.end_date : dr.end_date)
  const organizationCode = ref(p.organization_code || '')
  const orgChoices = ref<string[]>([])
  const statusHint = ref('选择日期后查询 PR 直接释放率')
  const empty = ref(false)
  const kpi = ref('—')
  const meta = ref('')
  const topLabel = ref('TOP3 计划员 · 区间')
  const tops = ref<Array<{ name: string; value: number | null }>>([])
  const rules = ref<string[]>([])
  const periodTitle = ref('BY计划期次')
  const periodSub = ref('')
  const barTitle = ref('BY计划员 · 释放率从高到低')
  const barMeta = ref('')
  const plannerTitle = ref('BY计划员 · 释放率趋势')
  const plannerMeta = ref('')
  const chartError = ref('')
  const loading = ref(false)
  const refreshing = ref(false)
  const skeleton = ref(true)
  const chartsHaveData = ref(false)

  let loadSeq = 0
  let periodChart: echarts.ECharts | null = null
  let barChart: echarts.ECharts | null = null
  let plannerChart: echarts.ECharts | null = null

  function disposeCharts() {
    periodChart?.dispose()
    barChart?.dispose()
    plannerChart?.dispose()
    periodChart = null
    barChart = null
    plannerChart = null
  }

  function beginChartLoad() {
    if (chartsHaveData.value) refreshing.value = true
    else skeleton.value = true
  }

  function endChartLoad() {
    refreshing.value = false
    skeleton.value = false
  }

  async function ensureCharts() {
    const els = [opts.periodEl.value, opts.barEl.value, opts.plannerEl.value]
    if (!(await waitForChartLayout(...els)) || els.some((el) => !el)) return false
    const [periodEl, barEl, plannerEl] = els as HTMLElement[]
    if (!periodChart || periodChart.getDom() !== periodEl) {
      periodChart?.dispose()
      periodChart = echarts.init(periodEl)
    }
    if (!barChart || barChart.getDom() !== barEl) {
      barChart?.dispose()
      barChart = echarts.init(barEl)
    }
    if (!plannerChart || plannerChart.getDom() !== plannerEl) {
      plannerChart?.dispose()
      plannerChart = echarts.init(plannerEl)
    }
    return true
  }

  function layoutBar(chart: BoardChartDef) {
    const count = chart.categories?.length || 0
    const rowHeight = chart.rowHeight || 32
    const visible = chart.visibleRows || 11
    if (opts.barEl.value) opts.barEl.value.style.height = `${Math.max(count, 1) * rowHeight + 24}px`
    if (opts.barScroll.value) opts.barScroll.value.style.maxHeight = `${visible * rowHeight + 28}px`
  }

  function paintChart(chart: echarts.ECharts | null, def: BoardChartDef | undefined) {
    if (!chart || !def) return
    chart.resize()
    chart.setOption(chartOption(def), true)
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
      const { rows } = await api.runDataset(MpoDataConfig.datasets.pr, {}, body)
      if (seq !== loadSeq) return
      const extra = (rows || [])
        .map((row) => String((row as Record<string, unknown>).organization_code || '').trim())
        .filter(Boolean)
      if (extra.length) {
        orgChoices.value = [...new Set([...orgChoices.value, ...extra])].sort((a, b) => a.localeCompare(b))
      }
      const spec = buildPrBoard(prReleaseToGrainRows(rows || []))
      const charts = spec.charts || []
      const hasTrend = Boolean(charts[0]?.chart?.categories?.length)
      empty.value = !hasTrend
      kpi.value = spec.kpi
      meta.value = spec.meta || ''
      topLabel.value = spec.topLabel || 'TOP3 计划员 · 区间'
      tops.value = spec.tops || []
      rules.value = charts[0]?.rules || []
      periodTitle.value = charts[0]?.chartLabel || 'BY计划期次'
      periodSub.value = charts[0]?.sub || ''
      barTitle.value = charts[1]?.title || barTitle.value
      barMeta.value = `${charts[1]?.chart?.categories?.length || 0}位（释放率降序，可滚动）`
      plannerTitle.value = charts[2]?.title || plannerTitle.value
      plannerMeta.value = `${charts[2]?.chart?.series?.length || 0}位计划员（全部趋势）`
      statusHint.value = hasTrend
        ? `已加载 ${charts[0]?.chart?.categories?.length || 0} 个期次` + (organizationCode.value ? ` · 组织 ${organizationCode.value}` : ' · 全部组织')
        : '当前日期区间与组织下无 PR 释放率数据'
      if (!hasTrend) {
        disposeCharts()
        chartsHaveData.value = false
        return
      }
      await nextTick()
      if (!(await ensureCharts())) {
        chartError.value = '图表容器未就绪，请重试查询'
        return
      }
      layoutBar(charts[1].chart!)
      paintChart(periodChart, charts[0].chart)
      paintChart(barChart, charts[1].chart)
      paintChart(plannerChart, charts[2].chart)
      chartsHaveData.value = true
    } catch (error) {
      if (seq !== loadSeq) return
      empty.value = true
      statusHint.value = '加载失败：' + (error instanceof Error ? error.message : String(error))
      chartError.value = statusHint.value
      disposeCharts()
    } finally {
      if (seq === loadSeq) {
        endChartLoad()
        loading.value = false
      }
    }
  }

  async function loadOrgChoices() {
    try {
      const { rows } = await api.runDataset(MpoDataConfig.datasets.pr_orgs, {})
      orgChoices.value = (rows || [])
        .map((row) => String((row as Record<string, unknown>).organization_code || '').trim())
        .filter(Boolean)
    } catch (error) {
      console.warn('组织列表加载失败', error)
    }
  }

  function onResize() {
    periodChart?.resize()
    barChart?.resize()
    plannerChart?.resize()
  }

  onMounted(() => {
    void loadOrgChoices()
    void loadBoard()
    window.addEventListener('resize', onResize)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('resize', onResize)
    disposeCharts()
  })

  return {
    startDate,
    endDate,
    organizationCode,
    orgChoices,
    statusHint,
    empty,
    kpi,
    meta,
    topLabel,
    tops,
    rules,
    periodTitle,
    periodSub,
    barTitle,
    barMeta,
    plannerTitle,
    plannerMeta,
    chartError,
    loading,
    refreshing,
    skeleton,
    chartsHaveData,
    loadBoard,
  }
}
