import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, type Ref } from 'vue'
import * as echarts from 'echarts'
import { api } from '../api'
import { MpoDataConfig } from './dataConfig'
import { mpoEchartsBase } from './mpoEchartsHub'
import { fulfillNaturalMonth, fulfillRecentMonthKeys } from './demandFulfillAdapter'
import { buildDemandFulfillBoardFromGrain } from './demandFulfillBoardAdapter'
import { mapMpoGrainRows } from './mpoGrain'
import {
  MPO_BAR_ROW_HEIGHT,
  MPO_FULFILL_TABLE_HEAD,
  MPO_VISIBLE_BAR_ROWS,
  applyMpoBarChartScroll,
  mpoBarChartInnerHeight,
} from './mpoBarChartScroll'

export function useDemandFulfill(opts: {
  chartEl: Ref<HTMLElement | null>
  wrapEl: Ref<HTMLElement | null>
  splitScroll: Ref<HTMLElement | null>
  splitInner: Ref<HTMLElement | null>
  demoSeedOnly?: Ref<boolean>
}) {
  const recentMonths = fulfillRecentMonthKeys()
  const monthKey = ref<string>(recentMonths[recentMonths.length - 1])
  const monthOptions = shallowRef<string[]>([...recentMonths])
  const statusHint = ref('数据集 mpo_demand_fulfill_rate · SQL 聚合（table_row / head）')
  const headEmpty = ref(false)
  const kpiDisplay = ref<string | null>(null)
  const metaText = ref('')
  const periodHint = ref('')
  const chartMeta = ref('')
  const tableRows = shallowRef<Array<{ name: string; count: number; rate: number; color: string }>>([])
  const chartError = ref('')
  const loading = ref(false)
  const refreshing = ref(false)
  const skeleton = ref(true)
  const chartsHaveData = ref(false)
  const showChartBlock = ref(false)

  let loadSeq = 0
  let barChart: echarts.ECharts | null = null
  let barWheelCleanup: (() => void) | null = null

  function formatPct(v: number | null | undefined) {
    if (v == null || Number.isNaN(v)) return '—'
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'
  }

  function fmtChart(v: number) {
    return Number(v).toFixed(2) + '%'
  }

  function monthLabel(key: string) {
    const w = fulfillNaturalMonth(key)
    return `${w.key.slice(0, 4)}-${w.key.slice(5, 7)}（${w.start}–${w.end}）`
  }

  function chartBodyHeight(rowCount: number) {
    return Math.max(MPO_BAR_ROW_HEIGHT + 28, mpoBarChartInnerHeight(rowCount) + 4)
  }

  function beginChartLoad() {
    const el = opts.wrapEl.value
    if (!el) return
    el.classList.remove('is-skeleton', 'is-refresh')
    if (chartsHaveData.value) {
      el.classList.add('is-refresh')
      refreshing.value = true
    } else {
      el.classList.add('is-skeleton')
      skeleton.value = true
    }
  }

  function endChartLoad() {
    opts.wrapEl.value?.classList.remove('is-skeleton', 'is-refresh')
    refreshing.value = false
    skeleton.value = false
  }

  function disposeChart() {
    barWheelCleanup?.()
    barWheelCleanup = null
    barChart?.dispose()
    barChart = null
  }

  function showChartError(message: string) {
    endChartLoad()
    chartsHaveData.value = false
    showChartBlock.value = false
    chartError.value = message
    headEmpty.value = true
    kpiDisplay.value = null
    metaText.value = ''
    periodHint.value = ''
    chartMeta.value = ''
    tableRows.value = []
    disposeChart()
  }

  async function waitForVisibleChartEl() {
    for (let i = 0; i < 8; i++) {
      await nextTick()
      const el = opts.chartEl.value
      if (!el) continue
      const rect = el.getBoundingClientRect()
      if (rect.width >= 8 && rect.height >= 8) return el
      await new Promise<void>((r) => requestAnimationFrame(() => r()))
    }
    return opts.chartEl.value
  }

  async function ensureChart(forceNew = false) {
    const el = await waitForVisibleChartEl()
    if (!el) return false
    chartError.value = ''
    if (forceNew || !barChart || barChart.getDom() !== el) {
      barChart?.dispose()
      barChart = echarts.init(el)
    }
    barChart.resize()
    return true
  }

  function applyViewState(view: Exclude<ReturnType<typeof buildDemandFulfillBoardFromGrain>, { empty: true }>) {
    headEmpty.value = false
    chartError.value = ''
    kpiDisplay.value = formatPct(view.kpi)
    metaText.value = view.meta
    periodHint.value = view.periodHint
    chartMeta.value = view.chartMeta
    tableRows.value = view.tableRows
    showChartBlock.value = view.tableRows.length > 0
  }

  async function renderChart(rows: typeof tableRows.value) {
    if (!(await ensureChart(true))) {
      chartError.value = '图表未初始化'
      return false
    }
    if (!barChart) return false

    const n = rows.length
    const h = chartBodyHeight(n)
    const splitFullH = MPO_FULFILL_TABLE_HEAD + n * MPO_BAR_ROW_HEIGHT + 8
    const { scrollable, cleanup } = applyMpoBarChartScroll({
      scrollEl: opts.splitScroll.value,
      innerEl: opts.splitInner.value,
      wrapEl: opts.wrapEl.value,
      rowCount: n,
      viewportExtra: MPO_FULFILL_TABLE_HEAD,
      innerFullHeight: splitFullH,
      prevCleanup: barWheelCleanup,
    })
    barWheelCleanup = cleanup
    if (opts.chartEl.value) opts.chartEl.value.style.height = `${mpoBarChartInnerHeight(n)}px`
    if (!scrollable) {
      if (opts.wrapEl.value) opts.wrapEl.value.style.minHeight = `${h}px`
      if (opts.splitInner.value) opts.splitInner.value.style.minHeight = ''
    }

    const e = mpoEchartsBase()
    const anim = scrollable
      ? {
          animation: false,
          animationDuration: 0,
          animationDurationUpdate: 0,
          stateAnimation: { duration: 0 },
        }
      : {
          animation: true,
          animationDuration: 1000,
          animationDurationUpdate: 560,
          animationEasing: 'cubicOut' as const,
          animationEasingUpdate: 'cubicOut' as const,
        }
    barChart.resize()
    barChart.setOption(
      {
        backgroundColor: 'transparent',
        ...anim,
        grid: { left: 8, right: 56, top: 12, bottom: 12, containLabel: false },
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
          formatter: (params: { data?: { count?: number; value?: number }; name?: string }[]) => {
            const p = params[0]
            const d = p?.data as { count?: number; value?: number } | undefined
            if (!d) return ''
            return `${p?.name || ''}<br/>料号数 ${Number(d.count ?? 0).toLocaleString('en-US')}<br/>满足率 ${fmtChart(Number(d.value ?? 0))}`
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
          show: false,
          data: rows.map((r) => r.name),
        },
        series: [
          {
            type: 'bar',
            data: rows.map((r) => ({
              value: r.rate,
              count: r.count,
              itemStyle: { color: r.color, borderRadius: [0, 3, 3, 0] },
            })),
            barMaxWidth: 14,
            barMinHeight: 2,
            label: {
              show: true,
              position: 'right',
              color: e.label,
              formatter: (p: { value: number }) => fmtChart(p.value),
            },
          },
        ],
      },
      true,
    )
    await new Promise<void>((r) => requestAnimationFrame(() => r()))
    barChart.resize()
    const scrollNote =
      n > MPO_VISIBLE_BAR_ROWS ? ` · 首屏${MPO_VISIBLE_BAR_ROWS}条，滚轮向下查看更多` : ''
    if (scrollNote && !chartMeta.value.includes('首屏')) {
      chartMeta.value = chartMeta.value + scrollNote
    }
    return true
  }

  async function loadRows() {
    const seq = ++loadSeq
    loading.value = true
    beginChartLoad()
    const w = fulfillNaturalMonth(monthKey.value)
    statusHint.value = `正在拉取 ${w.start}–${w.end} …`
    try {
      const body: Record<string, string> = {
        month_key: monthKey.value,
        start_date: w.start,
        end_date: w.end,
      }
      if (opts.demoSeedOnly?.value) body.demo_seed_only = '1'
      const { rows, truncated } = await api.runDataset(MpoDataConfig.datasets.fulfill, {}, body)
      if (seq !== loadSeq) return
      const grainRows = mapMpoGrainRows(rows || [])
      const view = buildDemandFulfillBoardFromGrain(grainRows)

      if (view.empty) {
        const hint = grainRows.length > 0 ? '聚合结果无 table_row（当月无需求计划料号）' : '接口返回 0 行'
        showChartError(view.hint || `「${monthLabel(monthKey.value)}」${hint}`)
        statusHint.value = view.hint || hint
        return
      }

      applyViewState(view)
      await nextTick()
      if (!(await renderChart(view.tableRows))) {
        showChartError('图表渲染失败')
        return
      }
      endChartLoad()
      chartsHaveData.value = true
      statusHint.value =
        `已加载 ${grainRows.length} 行聚合结果 · ${monthLabel(monthKey.value)}` +
        (opts.demoSeedOnly?.value ? ' · 模拟料号 FUL-DEMO-%' : '') +
        (truncated ? ' · 结果被截断' : '')
    } catch (e) {
      if (seq !== loadSeq) return
      statusHint.value = '拉取失败：' + (e instanceof Error ? e.message : String(e))
      showChartError('无法拉取满足率数据')
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }

  function setMonth(key: string) {
    monthKey.value = key
    loadRows()
  }

  function onResize() {
    barChart?.resize()
  }

  onMounted(() => {
    void loadRows()
    window.addEventListener('resize', onResize)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('resize', onResize)
    disposeChart()
  })

  return {
    monthKey,
    monthOptions,
    monthLabel,
    statusHint,
    headEmpty,
    kpiDisplay,
    metaText,
    periodHint,
    chartMeta,
    tableRows,
    chartError,
    loading,
    refreshing,
    skeleton,
    chartsHaveData,
    showChartBlock,
    setMonth,
    loadRows,
    formatPct,
  }
}