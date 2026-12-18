import { nextTick, onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import * as echarts from 'echarts'
import { api } from '../api'
import { MpoDataConfig } from './dataConfig'
import {
  buildForecastDashboard,
  forecastPeriodCodes,
  mapForecastRow,
  type ForecastAgg,
  type ForecastMode,
} from './forecastReleaseAdapter'
import { mpoPrDefaultRange } from './mpoPrDateDefaults'
import { queryParamsFromSearch } from './queryParams'
import { waitForChartLayout } from './waitChartLayout'
import { mpoEchartsBase } from './mpoEchartsHub'

export function useForecastRelease(opts: {
  trendEl: Ref<HTMLElement | null>
  barsEl: Ref<HTMLElement | null>
  wrapTrend: Ref<HTMLElement | null>
  wrapBars: Ref<HTMLElement | null>
}) {
  const q = new URLSearchParams(location.search)
  const p = queryParamsFromSearch(location.search)
  const dr = mpoPrDefaultRange()
  const startDate = ref(q.has('start_date') ? p.start_date : dr.start_date)
  const endDate = ref(q.has('end_date') ? p.end_date : dr.end_date)
  const orgCode = ref(p.organization_code || '')
  const orgChoices = ref<string[]>([])
  const periodCode = ref('')
  const periodOptions = ref<string[]>([])
  const mode = ref<ForecastMode>('LV2')
  const statusHint = ref('数据集 mpo_forecast_release · 表 themetis_data.jit_dun_demand_plan_qty_adj_detail')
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

  let aggRows: ForecastAgg[] = []
  let loadSeq = 0
  let trendChart: echarts.ECharts | null = null
  let barChart: echarts.ECharts | null = null

  function formatPct(v: number | null | undefined) {
    if (v === null || v === undefined || Number.isNaN(v)) return '—'
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'
  }

  function fmtInt(n: number) {
    return Number(n).toLocaleString('en-US')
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

  function paint() {
    const view = buildForecastDashboard(aggRows, periodCode.value, mode.value)
    if (!view.periods.length) {
      showChartError('当前日期区间与组织下无预测释放率数据')
      return
    }
    periodCode.value = view.period
    periodOptions.value = view.periods.map((item) => item.code)
    headEmpty.value = false
    kpiDisplay.value = formatPct(view.kpi)
    metaText.value = view.total
      ? `${view.period} · ${fmtInt(view.direct)} / ${fmtInt(view.total)}个料号直接释放`
      : `${view.period} · —`
    periodCountLabel.value = `${view.periods.length}个期次`
    barTitle.value = mode.value === 'LV3' ? 'LV3·组织品类' : 'LV2·按计划员'
    const unit = mode.value === 'LV3' ? '个组织品类' : '位计划员'
    barSub.value = `${view.period} · ${view.bars.length}${unit}（释放率升序）`
    if (!trendChart || !barChart) {
      chartError.value = '图表未初始化'
      return
    }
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
    endChartLoad()
    trendChart.clear()
    barChart.clear()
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
            symbolSize: (_v: number, p: { name?: string }) => (p?.name === view.period ? 12 : 6),
            data: view.periods.map((item) => ({
              value: item.rate ?? 0,
              itemStyle:
                item.code === view.period
                  ? { color: e.line, borderColor: '#e6ecf8', borderWidth: 1 }
                  : { color: e.line },
            })),
            itemStyle: { color: e.line },
            lineStyle: { color: e.line, width: 2 },
            areaStyle: { color: e.lineArea },
          },
        ],
      },
      true,
    )
    const h = Math.max(180, view.bars.length * 36 + 24)
    if (opts.barsEl.value) opts.barsEl.value.style.height = `${h}px`
    if (opts.wrapBars.value) opts.wrapBars.value.style.minHeight = `${h}px`
    barChart.resize()
    barChart.setOption(
      {
        backgroundColor: 'transparent',
        ...anim,
        grid: { left: 12, right: 56, top: 12, bottom: 8, containLabel: true },
        tooltip: {
          trigger: 'axis',
          formatter(params: unknown) {
            const list = Array.isArray(params) ? params : [params]
            const item = list[0] as { dataIndex?: number }
            const row = view.bars[item?.dataIndex ?? -1]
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
    statusHint.value = '正在拉取物料预测直接释放率…'
    try {
      const body: Record<string, string> = { start_date: startDate.value, end_date: endDate.value }
      if (orgCode.value) body.organization_code = orgCode.value
      const { rows, truncated } = await api.runDataset(MpoDataConfig.datasets.forecast, {}, body)
      if (seq !== loadSeq) return
      let rawRows = (rows || []) as Record<string, unknown>[]
      if (
        orgCode.value &&
        rawRows.some((r) => String(r.organization_code ?? '').trim())
      ) {
        rawRows = rawRows.filter((r) => String(r.organization_code ?? '').trim() === orgCode.value)
      }
      aggRows = rawRows.map((r) => mapForecastRow(r))
      const codes = forecastPeriodCodes(aggRows)
      if (!codes.includes(periodCode.value)) periodCode.value = codes[codes.length - 1] || ''
      if (!(await ensureCharts())) {
        statusHint.value = '图表容器未就绪，请重试查询'
        chartError.value = '图表容器未就绪'
        return
      }
      paint()
      statusHint.value =
        `已加载 ${codes.length} 个期次` +
        (orgCode.value ? ` · 组织 ${orgCode.value}` : ' · 全部组织') +
        (truncated ? ' · 结果被截断' : '')
    } catch (e) {
      if (seq !== loadSeq) return
      aggRows = []
      statusHint.value = '拉取失败：' + (e instanceof Error ? e.message : String(e))
      showChartError('无法拉取预测释放率数据')
    } finally {
      if (seq === loadSeq) {
        endChartLoad()
        loading.value = false
      }
    }
  }

  function onPeriodChange() {
    if (!aggRows.length) return
    void ensureCharts().then((ok) => {
      if (ok) paint()
    })
  }

  function setMode(next: ForecastMode) {
    if (mode.value === next) return
    mode.value = next
    void ensureCharts().then((ok) => {
      if (ok) paint()
    })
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
