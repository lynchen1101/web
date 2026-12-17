import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, type Ref } from 'vue'
import * as echarts from 'echarts'
import { api } from '../api'
import { MpoDataConfig } from './dataConfig'
import { mpoEchartsBase } from './mpoEchartsHub'
import {
  buildDemandFulfillDashboard,
  FULFILL_FIXED_WINDOWS,
  fulfillFetchSpan,
  mapDemandFulfillRow,
  monthKeysWithCandidatePeriods,
  type DemandFulfillRow,
} from './demandFulfillAdapter'

const ROW_H = 36

export function useDemandFulfill(opts: {
  chartEl: Ref<HTMLElement | null>
  wrapEl: Ref<HTMLElement | null>
  demoSeedOnly?: Ref<boolean>
}) {
  const monthKey = ref<string>(FULFILL_FIXED_WINDOWS[2].key)
  const monthOptions = shallowRef<string[]>([...FULFILL_FIXED_WINDOWS.map((w) => w.key)])
  const statusHint = ref('数据集 mpo_demand_fulfill_rate · 表 themetis_data.mrp_demand_plan_qty_adj_detail')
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

  let detailRows: DemandFulfillRow[] = []
  let loadSeq = 0
  let barChart: echarts.ECharts | null = null

  function formatPct(v: number | null | undefined) {
    if (v == null || Number.isNaN(v)) return '—'
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'
  }

  function fmtChart(v: number) {
    return Number(v).toFixed(2) + '%'
  }

  function monthLabel(key: string) {
    const w = FULFILL_FIXED_WINDOWS.find((x) => x.key === key)
    if (!w) return key
    return `${w.key.slice(0, 4)}-${w.key.slice(5, 7)}（${w.start}–${w.end}）`
  }

  function chartBodyHeight(rowCount: number) {
    return Math.max(ROW_H + 28, rowCount * ROW_H + 28)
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

  function applyViewState(view: Exclude<ReturnType<typeof buildDemandFulfillDashboard>, { empty: true }>) {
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

    const h = chartBodyHeight(rows.length)
    if (opts.chartEl.value) opts.chartEl.value.style.height = `${h}px`
    if (opts.wrapEl.value) opts.wrapEl.value.style.minHeight = `${h}px`

    const e = mpoEchartsBase()
    const anim = {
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
    return true
  }

  async function loadRows() {
    const seq = ++loadSeq
    loading.value = true
    beginChartLoad()
    const span = fulfillFetchSpan(monthKey.value)
    statusHint.value = `正在拉取 ${span.start_date}–${span.end_date} …`
    try {
      const body: Record<string, string> = { ...span }
      if (opts.demoSeedOnly?.value) body.demo_seed_only = '1'
      const { rows, truncated } = await api.runDataset(MpoDataConfig.datasets.fulfill, {}, body)
      if (seq !== loadSeq) return
      detailRows = (rows || []).map(mapDemandFulfillRow)
      const withPeriods = monthKeysWithCandidatePeriods(detailRows)
      if (withPeriods.length && !withPeriods.includes(monthKey.value)) {
        monthKey.value = withPeriods[withPeriods.length - 1]!
      }
      monthOptions.value = FULFILL_FIXED_WINDOWS.map((w) => w.key)

      const view = buildDemandFulfillDashboard(detailRows, { monthKey: monthKey.value })
      if (view.empty) {
        showChartError(view.hint || `「${monthLabel(monthKey.value)}」固定窗口内无期次或无达标料号`)
        statusHint.value = view.hint || '当前月份窗口无计算结果'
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
        `已加载 ${detailRows.length} 行 · ${monthLabel(monthKey.value)}` +
        (opts.demoSeedOnly?.value ? ' · 模拟料号 FUL-DEMO-%' : '') +
        (truncated ? ' · 结果被截断' : '')
    } catch (e) {
      if (seq !== loadSeq) return
      detailRows = []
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
    FULFILL_FIXED_WINDOWS,
  }
}