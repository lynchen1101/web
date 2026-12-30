import { nextTick, onMounted, onBeforeUnmount, ref, shallowRef, type Ref } from 'vue'
import * as echarts from 'echarts'
import { api } from '../api'
import { MpoDataConfig } from './dataConfig'
import {
  buildMrpAccuracyBoard,
  mapMrpAccuracyGrainRows,
} from './mrpAccuracyBoardAdapter'
import { mrpAccuracyUniquePeriodOptions } from './mrpAccuracyAdapter'
import { waitForChartLayout } from './waitChartLayout'
import {
  MPO_VISIBLE_BAR_ROWS,
  applyMpoBarChartScroll,
  mpoBarChartInnerHeight,
} from './mpoBarChartScroll'

export const MRP_ACCURACY_FIGURES = ['DUN-DAY', 'DUN-TIME'] as const

type TrendView = ReturnType<typeof buildMrpAccuracyBoard>['trend']
type Lv2View = ReturnType<typeof buildMrpAccuracyBoard>['lv2']

export function useMrpAccuracy(opts: {
  trendEl: Ref<HTMLElement | null>
  barsEl: Ref<HTMLElement | null>
  barScroll: Ref<HTMLElement | null>
  wrapTrend: Ref<HTMLElement | null>
  wrapBars: Ref<HTMLElement | null>
  routeFigure?: string | null
}) {
  const periodCode = ref('')
  const periodOptions = ref<Array<{ code: string; start: string; end: string }>>([])
  const periodMeta = ref<Record<string, { start: string; end: string }>>({})
  const orgCode = ref('')
  const orgChoices = ref<string[]>([])
  const dimension = ref<(typeof MRP_ACCURACY_FIGURES)[number]>('DUN-DAY')
  const statusHint = ref(
    '期次：数据集 mrp_jit_ok_rate_periods；看板：数据集 mrp_jit_ok_rate（SQL 聚合，表 themetis_data.mrp_business_jit_ok_rate）',
  )
  const headEmpty = ref(false)
  const kpiDisplay = ref<string | null>(null)
  const topItems = shallowRef<Array<{ name: string; value: number | null }>>([])
  const dimensionPointCount = ref(0)
  const lv2Meta = ref('')
  const chartError = ref('')
  const refreshing = ref(false)
  const skeleton = ref(true)

  let loadSeq = 0
  const chartsHaveData = ref(false)
  let lastTrendPaintKey = ''
  let loadedQueryTag = ''
  let trendChart: echarts.ECharts | null = null
  let barChart: echarts.ECharts | null = null
  let barWheelCleanup: (() => void) | null = null

  function initDimensionFromRoute() {
    const sk = opts.routeFigure || ''
    if (sk && (MRP_ACCURACY_FIGURES as readonly string[]).includes(sk)) {
      dimension.value = sk as (typeof MRP_ACCURACY_FIGURES)[number]
    }
  }

  function displayStartEnd() {
    const meta = periodMeta.value[periodCode.value] || { start: '', end: '' }
    return { start: meta.start || '-', end: meta.end || '-' }
  }

  function dateRangeParams() {
    const meta = periodMeta.value[periodCode.value] || { start: '', end: '' }
    return { start_date: meta.start, end_date: meta.end }
  }

  function currentQueryTag() {
    return `${periodCode.value}|${dimension.value}|${orgCode.value || '*'}`
  }

  function trendPaintKey(trend: TrendView) {
    return `${currentQueryTag()}|${trend.categories?.length || 0}`
  }

  function needsHardRepaint(trend: TrendView) {
    if (!chartsHaveData.value || !loadedQueryTag) return true
    const tag = currentQueryTag()
    const prevParts = loadedQueryTag.split('|')
    const parts = tag.split('|')
    if (prevParts[0] !== parts[0] || prevParts[1] !== parts[1]) return true
    const prevN = lastTrendPaintKey.split('|').pop() || ''
    const newN = String(trend.categories?.length || 0)
    return prevN !== newN
  }

  function thresholdColor(value: number | null) {
    if (value == null) return '#8c9ab5'
    if (value >= 90) return '#22c55e'
    if (value >= 70) return '#f5b400'
    if (value >= 30) return '#f08a24'
    return '#d9363e'
  }

  function formatPct(v: number | null | undefined) {
    return v === null || v === undefined ? '-' : Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'
  }

  function fmtChart(v: number | null | undefined) {
    return v === null || v === undefined ? '-' : Number(v).toFixed(2) + '%'
  }

  function beginChartLoad() {
    const wraps = [opts.wrapTrend.value, opts.wrapBars.value].filter(Boolean) as HTMLElement[]
    wraps.forEach((el) => {
      el.classList.remove('is-skeleton', 'is-refresh')
      if (chartsHaveData.value) {
        el.classList.add('is-refresh')
        refreshing.value = true
      } else {
        el.classList.add('is-skeleton')
        skeleton.value = true
      }
    })
  }

  function endChartLoad() {
    const wraps = [opts.wrapTrend.value, opts.wrapBars.value].filter(Boolean) as HTMLElement[]
    wraps.forEach((el) => {
      el.classList.remove('is-skeleton', 'is-refresh')
    })
    refreshing.value = false
    skeleton.value = false
  }

  function disposeCharts() {
    barWheelCleanup?.()
    barWheelCleanup = null
    trendChart?.dispose()
    barChart?.dispose()
    trendChart = null
    barChart = null
  }

  function showChartError(message: string) {
    endChartLoad()
    chartsHaveData.value = false
    lastTrendPaintKey = ''
    loadedQueryTag = ''
    chartError.value = message
    disposeCharts()
  }

  async function ensureCharts() {
    const trendEl = opts.trendEl.value
    const barsEl = opts.barsEl.value
    chartError.value = ''
    if (!(await waitForChartLayout(trendEl, barsEl)) || !trendEl || !barsEl) return false
    const trendRect = trendEl.getBoundingClientRect()
    const barsRect = barsEl.getBoundingClientRect()
    if (!trendChart || trendChart.getDom() !== trendEl) {
      trendChart?.dispose()
      trendChart = echarts.init(trendEl)
    }
    if (!barChart || barChart.getDom() !== barsEl) {
      barChart?.dispose()
      barChart = echarts.init(barsEl)
    }
    if (trendRect.width < 2 || barsRect.width < 2) {
      await new Promise<void>((r) => requestAnimationFrame(() => r()))
      trendChart.resize()
      barChart.resize()
    }
    return true
  }

  function chartAnimOpts(hardRepaint: boolean) {
    const ms = hardRepaint ? 420 : 560
    return {
      animation: true,
      animationDuration: ms,
      animationDurationUpdate: ms,
      animationEasing: 'cubicOut' as const,
      animationEasingUpdate: 'cubicOut' as const,
    }
  }

  function trendOption(trend: TrendView, hardRepaint: boolean) {
    const vals = (trend.series[0]?.data || []).filter((x): x is number => x != null)
    const max = vals.length ? Math.max(...vals) : 0
    return {
      backgroundColor: 'transparent',
      ...chartAnimOpts(hardRepaint),
      grid: { left: 16, right: 28, top: 24, bottom: trend.dataZoom ? 40 : 8, containLabel: true },
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => fmtChart(v) },
      dataZoom: trend.dataZoom
        ? [{ type: 'slider', xAxisIndex: 0, bottom: 4, height: 14, start: 0, end: 100, filterMode: 'none' }]
        : [],
      xAxis: {
        type: 'category',
        data: trend.categories,
        boundaryGap: false,
        axisLabel: { color: '#8c9ab5', fontSize: 11, rotate: trend.labelRotate || 0 },
        axisLine: { lineStyle: { color: 'rgba(140, 154, 181, 0.25)' } },
      },
      yAxis: {
        type: 'value',
        min: trend.min ?? 0,
        max: trend.max ?? (max > 0 && max <= 200 ? 200 : undefined),
        axisLabel: { color: '#8c9ab5', formatter: '{value}%' },
        splitLine: { lineStyle: { color: 'rgba(140, 154, 181, 0.15)' } },
      },
      series: [
        {
          name: '准确率',
          type: 'line',
          smooth: true,
          smoothMonotone: 'x',
          clip: false,
          symbolSize: 6,
          symbol: 'circle',
          data: trend.series[0].data,
          itemStyle: { color: '#4da3ff' },
          lineStyle: { color: '#4da3ff', width: 2 },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(77,163,255,0.32)' },
                { offset: 1, color: 'rgba(77,163,255,0.02)' },
              ],
            },
          },
        },
      ],
    }
  }

  function barOption(lv2: Lv2View, hardRepaint: boolean, barScrollable: boolean) {
    return {
      backgroundColor: 'transparent',
      ...(barScrollable
        ? {
            animation: false,
            animationDuration: 0,
            animationDurationUpdate: 0,
            stateAnimation: { duration: 0 },
          }
        : chartAnimOpts(hardRepaint)),
      grid: { left: 12, right: 48, top: 12, bottom: 8, containLabel: true },
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => fmtChart(v) },
      xAxis: {
        type: 'value',
        min: 0,
        axisLabel: { color: '#8c9ab5', formatter: '{value}%' },
        splitLine: { lineStyle: { color: 'rgba(140, 154, 181, 0.15)' } },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: lv2.categories,
        axisLabel: { color: '#8c9ab5', fontSize: 11 },
        axisLine: { lineStyle: { color: 'rgba(140, 154, 181, 0.25)' } },
      },
      series: [
        {
          name: '准确率',
          type: 'bar',
          data: lv2.series[0].data,
          barMaxWidth: 14,
          itemStyle: { color: '#f0a030', borderRadius: [0, 3, 3, 0] },
          label: { show: true, position: 'right', color: '#8c9ab5', formatter: (p: { value: number }) => fmtChart(p.value) },
        },
      ],
    }
  }

  function refreshView(grainRows: ReturnType<typeof mapMrpAccuracyGrainRows>) {
    const v = buildMrpAccuracyBoard(grainRows, dimension.value)
    if (v.dimensionPointCount === 0) {
      headEmpty.value = true
      showChartError('当前条件下无数据')
      return
    }
    headEmpty.value = false
    kpiDisplay.value = formatPct(v.kpi)
    topItems.value = v.top
    dimensionPointCount.value = v.dimensionPointCount
    const lv2Rows = v.lv2.categories?.length || 0
    const scrollNote =
      lv2Rows > MPO_VISIBLE_BAR_ROWS ? ` · 首屏${MPO_VISIBLE_BAR_ROWS}条，滚轮向下查看更多` : ''
    lv2Meta.value = `${v.lv2Total}个品类 · 展示${lv2Rows}行（其余升序${scrollNote}）`
    if (!trendChart || !barChart) {
      chartError.value = '图表未初始化'
      return
    }
    const hardRepaint = needsHardRepaint(v.trend)
    lastTrendPaintKey = trendPaintKey(v.trend)
    loadedQueryTag = currentQueryTag()
    endChartLoad()
    trendChart.clear()
    barChart.clear()
    trendChart.resize()
    trendChart.setOption(trendOption(v.trend, hardRepaint), hardRepaint
      ? { notMerge: true, replaceMerge: ['dataZoom', 'xAxis', 'yAxis', 'grid', 'series'] }
      : { notMerge: false })
    const barCount = v.lv2.categories?.length || 0
    const barH = Math.max(180, mpoBarChartInnerHeight(barCount))
    const { scrollable: barScrollable, cleanup } = applyMpoBarChartScroll({
      scrollEl: opts.barScroll.value,
      innerEl: opts.barsEl.value,
      wrapEl: opts.wrapBars.value,
      rowCount: barCount,
      prevCleanup: barWheelCleanup,
    })
    barWheelCleanup = cleanup
    if (!barScrollable) {
      if (opts.barsEl.value) opts.barsEl.value.style.height = `${barH}px`
      if (opts.wrapBars.value) opts.wrapBars.value.style.minHeight = `${barH}px`
    }
    barChart.resize()
    barChart.setOption(barOption(v.lv2, hardRepaint, barScrollable), hardRepaint)
    chartsHaveData.value = true
  }

  async function loadPeriodMeta() {
    const res = await api.runDataset(MpoDataConfig.datasets.mrp_accuracy_periods, {})
    const periods = mrpAccuracyUniquePeriodOptions(res.rows || [])
    periodMeta.value = {}
    periods.forEach((p) => {
      periodMeta.value[p.code] = { start: p.start, end: p.end }
    })
    periodOptions.value = periods
    if (!periods.length) {
      periodCode.value = ''
      return false
    }
    const codes = periods.map((p) => p.code)
    if (!codes.includes(periodCode.value)) periodCode.value = codes[0]
    return true
  }

  async function loadOrgChoicesForPeriod() {
    if (!periodCode.value) return
    const { rows } = await api.runDataset(MpoDataConfig.datasets.mrp_accuracy_orgs, {}, {
      planning_period_code: periodCode.value,
    })
    orgChoices.value = (rows || [])
      .map((r) => String(r.organization_code ?? '').trim())
      .filter(Boolean)
  }

  async function syncOrgChoicesFromPeriod() {
    const selected = orgCode.value
    await loadOrgChoicesForPeriod()
    if (selected && !orgChoices.value.includes(selected)) orgCode.value = ''
  }

  const loading = ref(false)

  async function loadRows(opts?: { refreshOrgChoices?: boolean }) {
    const seq = ++loadSeq
    const queryTagAtStart = currentQueryTag()
    loading.value = true
    if (!periodCode.value) {
      statusHint.value = '请先选择期次'
      loading.value = false
      return
    }
    const dates = dateRangeParams()
    if (!dates.start_date || !dates.end_date) {
      statusHint.value = '期次缺少开始/结束日期'
      loading.value = false
      return
    }
    beginChartLoad()
    statusHint.value = `正在拉取 ${dimension.value} …`
    try {
      if (seq !== loadSeq || currentQueryTag() !== queryTagAtStart) return
      const body: Record<string, string> = {
        planning_period_code: periodCode.value,
        figure_code: dimension.value,
        start_date: dates.start_date,
        end_date: dates.end_date,
      }
      if (orgCode.value) body.organization_code = orgCode.value
      const { rows, truncated } = await api.runDataset(MpoDataConfig.datasets.mrp_accuracy, {}, body)
      if (seq !== loadSeq || currentQueryTag() !== queryTagAtStart) return
      const grainRows = mapMrpAccuracyGrainRows(rows || [])
      if (opts?.refreshOrgChoices) {
        await syncOrgChoicesFromPeriod()
      } else if (!orgChoices.value.length) {
        await loadOrgChoicesForPeriod()
      }
      if (!(await ensureCharts())) {
        statusHint.value = '图表容器未就绪，请重试查询'
        chartError.value = '图表容器未就绪'
        return
      }
      refreshView(grainRows)
      statusHint.value =
        `已加载 ${grainRows.length} 行聚合结果 · ${dimension.value}` +
        (orgCode.value ? ` · 组织 ${orgCode.value}` : ' · 全部组织') +
        (truncated ? ' · 结果被截断' : '')
    } catch (e) {
      if (seq !== loadSeq) return
      statusHint.value = '拉取失败：' + (e instanceof Error ? e.message : String(e))
      showChartError('无法拉取准确率数据')
    } finally {
      if (seq === loadSeq) {
        endChartLoad()
        loading.value = false
      }
    }
  }

  async function onPeriodChange() {
    loadSeq++
    loading.value = true
    lastTrendPaintKey = ''
    loadedQueryTag = ''
    const prevOrg = orgCode.value
    orgChoices.value = []
    try {
      await loadOrgChoicesForPeriod()
    } catch (e) {
      loading.value = false
      throw e
    }
    orgCode.value = prevOrg && orgChoices.value.includes(prevOrg) ? prevOrg : ''
    await loadRows()
  }

  async function setDimension(d: (typeof MRP_ACCURACY_FIGURES)[number]) {
    if (dimension.value === d) return
    dimension.value = d
    lastTrendPaintKey = ''
    loadedQueryTag = ''
    await loadRows()
  }

  async function boot() {
    loading.value = true
    statusHint.value = '正在加载期次…'
    try {
      const ok = await loadPeriodMeta()
      if (!ok) {
        showChartError('无期次元数据')
        statusHint.value = '期次列表为空'
        return
      }
      await nextTick()
      await loadOrgChoicesForPeriod()
      await loadRows()
    } catch (e) {
      statusHint.value = '期次加载失败：' + (e instanceof Error ? e.message : String(e))
      showChartError('无法加载期次')
    } finally {
      loading.value = false
    }
  }

  function onResize() {
    trendChart?.resize()
    barChart?.resize()
  }

  onMounted(() => {
    initDimensionFromRoute()
    void boot()
    window.addEventListener('resize', onResize)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('resize', onResize)
    disposeCharts()
  })

  return {
    periodCode,
    periodOptions,
    orgCode,
    orgChoices,
    dimension,
    statusHint,
    headEmpty,
    kpiDisplay,
    topItems,
    dimensionPointCount,
    lv2Meta,
    chartError,
    loading,
    refreshing,
    skeleton,
    chartsHaveData,
    displayStartEnd,
    loadRows,
    onPeriodChange,
    setDimension,
    thresholdColor,
    formatPct,
    MRP_ACCURACY_FIGURES,
  }
}