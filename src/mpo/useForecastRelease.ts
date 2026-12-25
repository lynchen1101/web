import { nextTick, onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import * as echarts from 'echarts'
import { api } from '../api'
import { MpoDataConfig } from './dataConfig'
import {
  buildForecastDashboard,
  mapForecastBarRow,
  mapForecastLv1Row,
  type ForecastBarRow,
  type ForecastLv1Row,
  type ForecastMode,
} from './forecastReleaseAdapter'
import { mpoReportDefaultRange } from './mpoPrDateDefaults'
import { queryParamsFromSearch } from './queryParams'
import { waitForChartLayout } from './waitChartLayout'
import { mpoEchartsBase } from './mpoEchartsHub'

const VISIBLE_BAR_ROWS = 10
const BAR_ROW_HEIGHT = 36

export function useForecastRelease(opts: {
  trendEl: Ref<HTMLElement | null>
  barsEl: Ref<HTMLElement | null>
  barScroll: Ref<HTMLElement | null>
  wrapTrend: Ref<HTMLElement | null>
  wrapBars: Ref<HTMLElement | null>
}) {
  const q = new URLSearchParams(location.search)
  const p = queryParamsFromSearch(location.search)
  const dr = mpoReportDefaultRange()
  const startDate = ref(q.has('start_date') ? p.start_date : dr.start_date)
  const endDate = ref(q.has('end_date') ? p.end_date : dr.end_date)
  const orgCode = ref(p.organization_code || '')
  const orgChoices = ref<string[]>([])
  const periodCode = ref('')
  const periodOptions = ref<string[]>([])
  const mode = ref<ForecastMode>('LV2')
  const statusHint = ref(
    'LV1 mpo_forecast_release · LV2/LV3 mpo_forecast_release_lv2/lv3 · 表 mrp_demand_plan_qty_adj_detail',
  )
  const headEmpty = ref(false)
  const kpiDisplay = ref<string | null>(null)
  const metaText = ref('')
  const barTitle = ref('LV2·按计划员')
  const barSub = ref('')
  const periodCountLabel = ref('')
  const chartError = ref('')
  const loading = ref(false)
  const refreshing = ref(false)
  const skeleton = ref(true)
  const chartsHaveData = ref(false)

  let lv1Rows: ForecastLv1Row[] = []
  let barRows: ForecastBarRow[] = []
  let loadSeq = 0
  let barLoadSeq = 0
  let trendChart: echarts.ECharts | null = null
  let barChart: echarts.ECharts | null = null
  let barWheelCleanup: (() => void) | null = null

  function formatPct(v: number | null | undefined) {
    if (v === null || v === undefined || Number.isNaN(v)) return '—'
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'
  }

  function fmtInt(n: number) {
    return Number(n).toLocaleString('en-US')
  }

  function filterBody(): Record<string, string> {
    const body: Record<string, string> = { start_date: startDate.value, end_date: endDate.value }
    if (orgCode.value) body.organization_code = orgCode.value
    return body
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
    wraps.forEach((el) => el.classList.remove('is-skeleton', 'is-refresh'))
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
    chartError.value = message
    headEmpty.value = true
    kpiDisplay.value = null
    metaText.value = ''
    disposeCharts()
  }

  async function ensureCharts() {
    const trendEl = opts.trendEl.value
    const barsEl = opts.barsEl.value
    chartError.value = ''
    if (!(await waitForChartLayout(trendEl, barsEl)) || !trendEl || !barsEl) return false
    if (!trendChart || trendChart.getDom() !== trendEl) {
      trendChart?.dispose()
      trendChart = echarts.init(trendEl)
    }
    if (!barChart || barChart.getDom() !== barsEl) {
      barChart?.dispose()
      barChart = echarts.init(barsEl)
    }
    const trendRect = trendEl.getBoundingClientRect()
    const barsRect = barsEl.getBoundingClientRect()
    if (trendRect.width < 2 || barsRect.width < 2) {
      await new Promise<void>((r) => requestAnimationFrame(() => r()))
      trendChart.resize()
      barChart.resize()
    }
    return true
  }

  type ForecastView = ReturnType<typeof buildForecastDashboard>

  function applyBarChartScroll(barCount: number) {
    const scroll = opts.barScroll.value
    const inner = opts.barsEl.value
    const wrap = opts.wrapBars.value
    barWheelCleanup?.()
    barWheelCleanup = null
    const useScroll = barCount > VISIBLE_BAR_ROWS
    const viewportH = VISIBLE_BAR_ROWS * BAR_ROW_HEIGHT + 28
    const fullH = Math.max(barCount, 1) * BAR_ROW_HEIGHT + 24
    if (scroll) {
      scroll.style.overflowY = useScroll ? 'auto' : 'hidden'
      scroll.style.maxHeight = useScroll ? `${viewportH}px` : ''
      scroll.scrollTop = 0
    }
    if (inner) inner.style.height = useScroll ? `${fullH}px` : ''
    if (wrap) {
      wrap.style.minHeight = useScroll ? `${viewportH}px` : ''
      wrap.classList.toggle('chart-wrap--bar-scroll', useScroll)
    }
    if (useScroll && scroll) {
      const onWheel = (e: WheelEvent) => {
        const canScroll = scroll.scrollHeight > scroll.clientHeight
        if (!canScroll) return
        scroll.scrollTop += e.deltaY
        e.preventDefault()
      }
      scroll.addEventListener('wheel', onWheel, { passive: false })
      barWheelCleanup = () => scroll.removeEventListener('wheel', onWheel)
    }
    return useScroll
  }

  function bindBarChartWheelToScroll() {
    if (!barChart || !opts.barScroll.value) return
    const scroll = opts.barScroll.value
    if (scroll.scrollHeight <= scroll.clientHeight) return
    const zr = barChart.getZr()
    const onZrWheel = (e: { event: WheelEvent }) => {
      const ev = e.event
      scroll.scrollTop += ev.deltaY
      ev.preventDefault()
    }
    zr.on('mousewheel', onZrWheel)
    const prev = barWheelCleanup
    barWheelCleanup = () => {
      prev?.()
      zr.off('mousewheel', onZrWheel)
    }
  }

  function paintTrend(view: ForecastView) {
    if (!trendChart) return
    const rates = view.periods.map((item) => item.rate).filter((v): v is number => v != null)
    const lo = rates.length ? Math.min(...rates) : 0
    const hi = rates.length ? Math.max(...rates) : 100
    const yMin = Math.max(0, Math.floor(lo - 5))
    const yMax = Math.min(100, Math.max(Math.ceil(hi + 5), yMin + 10))
    const e = mpoEchartsBase()
    const anim = {
      animation: true,
      animationDuration: 420,
      animationDurationUpdate: 420,
      animationEasing: 'cubicOut' as const,
      animationEasingUpdate: 'cubicOut' as const,
    }
    trendChart.clear()
    trendChart.resize()
    trendChart.setOption(
      {
        backgroundColor: 'transparent',
        ...anim,
        grid: { left: 16, right: 28, top: 24, bottom: 8, containLabel: true },
        tooltip: {
          trigger: 'axis',
          formatter(params: unknown) {
            const list = Array.isArray(params) ? params : [params]
            const item = list[0] as { dataIndex?: number; name?: string }
            const row = view.periods[item?.dataIndex ?? -1]
            if (!row) return ''
            return `${row.code}<br/>${fmtInt(row.direct)} / ${fmtInt(row.total)}<br/>${formatPct(row.rate)}`
          },
        },
        xAxis: {
          type: 'category',
          data: view.periods.map((item) => item.code),
          boundaryGap: false,
          axisLabel: { ...e.axisLabel, rotate: view.periods.length > 8 ? 30 : 0 },
          axisLine: e.axisLine,
        },
        yAxis: {
          type: 'value',
          min: yMin,
          max: yMax,
          axisLabel: { color: e.axisLabel.color, formatter: '{value}%' },
          splitLine: e.splitLine,
        },
        series: [
          {
            name: '直接释放率',
            type: 'line',
            smooth: true,
            symbol: 'circle',
            symbolSize: 6,
            data: view.periods.map((item) => ({
              value: item.rate ?? 0,
              itemStyle: { color: e.line },
            })),
            itemStyle: { color: e.line },
            lineStyle: { color: e.line, width: 2 },
            areaStyle: { color: e.lineArea },
          },
        ],
      },
      true,
    )
  }

  function paint(paintOpts?: { refreshTrend?: boolean }) {
    const refreshTrend = paintOpts?.refreshTrend !== false
    const view = buildForecastDashboard(lv1Rows, barRows, periodCode.value)
    if (!view.periods.length) {
      showChartError('当前日期区间与组织下无预测释放率数据')
      return
    }
    periodOptions.value = view.periods.map((item) => item.code).reverse()
    if (!periodOptions.value.includes(periodCode.value)) {
      periodCode.value = periodOptions.value[0] || ''
    }
    headEmpty.value = false
    kpiDisplay.value = formatPct(view.kpi)
    metaText.value = view.total
      ? `${view.period} · ${fmtInt(view.direct)} / ${fmtInt(view.total)}个料号直接释放`
      : `${view.period} · —`
    periodCountLabel.value = `${view.periods.length}个期次`
    barTitle.value = mode.value === 'LV3' ? 'LV3·组织品类' : 'LV2·按计划员'
    const unit = mode.value === 'LV3' ? '个组织品类' : '位计划员'
    const scrollHint =
      view.bars.length > VISIBLE_BAR_ROWS
        ? ` · 首屏${VISIBLE_BAR_ROWS}条，滚轮向下查看更多`
        : ''
    barSub.value = `${view.period} · ${view.bars.length}${unit}（释放率升序${scrollHint}）`
    if (!trendChart || !barChart) {
      chartError.value = '图表未初始化'
      return
    }
    const e = mpoEchartsBase()
    endChartLoad()
    if (refreshTrend) paintTrend(view)
    barChart.clear()
    const n = view.bars.length
    const h = Math.max(180, n * BAR_ROW_HEIGHT + 24)
    const barScrollable = applyBarChartScroll(n)
    if (!barScrollable) {
      if (opts.barsEl.value) opts.barsEl.value.style.height = `${h}px`
      if (opts.wrapBars.value) opts.wrapBars.value.style.minHeight = `${h}px`
    }
    const anim = barScrollable
      ? {
          animation: false,
          animationDuration: 0,
          animationDurationUpdate: 0,
          stateAnimation: { duration: 0 },
        }
      : {
          animation: true,
          animationDuration: 420,
          animationDurationUpdate: 420,
          animationEasing: 'cubicOut' as const,
          animationEasingUpdate: 'cubicOut' as const,
        }
    barChart.resize()
    barChart.setOption(
      {
        backgroundColor: 'transparent',
        ...anim,
        grid: { left: 12, right: 56, top: 12, bottom: 8, containLabel: true },
        tooltip: {
          trigger: 'item',
          confine: true,
          appendToBody: false,
          formatter(params: unknown) {
            const p = (Array.isArray(params) ? params[0] : params) as { dataIndex?: number }
            const row = view.bars[p?.dataIndex ?? -1]
            if (!row) return ''
            return `${row.label}<br/>${fmtInt(row.direct)} / ${fmtInt(row.total)}<br/>${formatPct(row.rate)}`
          },
        },
        xAxis: {
          type: 'value',
          min: 0,
          max: 100,
          axisLabel: { color: e.axisLabel.color, formatter: '{value}%' },
          splitLine: e.splitLine,
        },
        yAxis: {
          type: 'category',
          inverse: true,
          data: view.bars.map((item) => item.label),
          axisLabel: e.axisLabel,
          axisLine: e.axisLine,
        },
        series: [
          {
            name: '直接释放率',
            type: 'bar',
            data: view.bars.map((item) => item.rate ?? 0),
            barMaxWidth: 14,
            itemStyle: { color: e.bar, borderRadius: [0, 3, 3, 0] },
            emphasis: { disabled: true },
            label: {
              show: true,
              position: 'right',
              color: e.label,
              formatter: (point: { value: number }) => formatPct(point.value),
            },
          },
        ],
      },
      true,
    )
    if (barScrollable) bindBarChartWheelToScroll()
    chartsHaveData.value = true
  }

  async function loadOrgChoices() {
    try {
      const orgDataset = MpoDataConfig.datasets.forecast_orgs ?? MpoDataConfig.datasets.call_orgs
      const { rows } = await api.runDataset(orgDataset, {})
      orgChoices.value = (rows || [])
        .map((r) => String((r as Record<string, unknown>).organization_code || '').trim())
        .filter(Boolean)
    } catch (e) {
      console.warn('组织列表加载失败', e)
    }
  }

  async function loadBars() {
    if (!periodCode.value) {
      barRows = []
      return
    }
    const seq = ++barLoadSeq
    const ds =
      mode.value === 'LV3' ? MpoDataConfig.datasets.forecast_lv3 : MpoDataConfig.datasets.forecast_lv2
    if (!ds) throw new Error('缺少 forecast_lv2 / forecast_lv3 数据集 ID，请执行 register-mpo-datasets.mjs')
    const body: Record<string, string> = {
      ...filterBody(),
      planning_period_code: periodCode.value,
    }
    const { rows } = await api.runDataset(ds, {}, body)
    if (seq !== barLoadSeq) return
    barRows = (rows || []).map((r) => mapForecastBarRow(r as Record<string, unknown>))
  }

  async function loadRows() {
    if (!startDate.value || !endDate.value) {
      statusHint.value = '请先选择开始与结束日期'
      return
    }
    if (startDate.value > endDate.value) {
      statusHint.value = '开始日期不能晚于结束日期'
      return
    }
    const seq = ++loadSeq
    loading.value = true
    beginChartLoad()
    statusHint.value = '正在拉取 LV1 期次…'
    try {
      const { rows, truncated } = await api.runDataset(MpoDataConfig.datasets.forecast, {}, filterBody())
      if (seq !== loadSeq) return
      lv1Rows = (rows || []).map((r) => mapForecastLv1Row(r as Record<string, unknown>))
      if (!lv1Rows.length) {
        barRows = []
        showChartError('当前日期区间与组织下无预测释放率数据')
        return
      }
      periodOptions.value = lv1Rows.map((r) => r.periodCode).filter(Boolean).reverse()
      if (!periodOptions.value.includes(periodCode.value)) {
        periodCode.value = periodOptions.value[0] || ''
      }
      statusHint.value = `正在拉取 ${mode.value}…`
      await loadBars()
      if (seq !== loadSeq) return
      if (!(await ensureCharts())) {
        statusHint.value = '图表容器未就绪，请重试查询'
        chartError.value = '图表容器未就绪'
        return
      }
      paint()
      statusHint.value =
        `已加载 ${lv1Rows.length} 个期次 · ${mode.value} ${barRows.length} 行` +
        (orgCode.value ? ` · 组织 ${orgCode.value}` : ' · 全部组织') +
        (truncated ? ' · LV1 结果被截断' : '')
    } catch (e) {
      if (seq !== loadSeq) return
      lv1Rows = []
      barRows = []
      statusHint.value = '拉取失败：' + (e instanceof Error ? e.message : String(e))
      showChartError('无法拉取预测释放率数据')
    } finally {
      if (seq === loadSeq) {
        endChartLoad()
        loading.value = false
      }
    }
  }

  async function reloadBarsOnly() {
    if (!lv1Rows.length || !periodCode.value) return
    const seq = loadSeq
    beginChartLoad()
    try {
      await loadBars()
      if (seq !== loadSeq) return
      if (!(await ensureCharts())) return
      paint({ refreshTrend: false })
    } catch (e) {
      statusHint.value = '柱状图拉取失败：' + (e instanceof Error ? e.message : String(e))
    } finally {
      endChartLoad()
    }
  }

  function onPeriodChange() {
    void reloadBarsOnly()
  }

  function setMode(next: ForecastMode) {
    if (mode.value === next) return
    mode.value = next
    void reloadBarsOnly()
  }

  function onResize() {
    trendChart?.resize()
    barChart?.resize()
  }

  onMounted(() => {
    void loadOrgChoices()
    void loadRows()
    window.addEventListener('resize', onResize)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('resize', onResize)
    barWheelCleanup?.()
    barWheelCleanup = null
    disposeCharts()
  })

  return {
    startDate,
    endDate,
    orgCode,
    orgChoices,
    periodCode,
    periodOptions,
    mode,
    statusHint,
    headEmpty,
    kpiDisplay,
    metaText,
    barTitle,
    barSub,
    periodCountLabel,
    chartError,
    loading,
    refreshing,
    skeleton,
    chartsHaveData,
    loadRows,
    onPeriodChange,
    setMode,
  }
}