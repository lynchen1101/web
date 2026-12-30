import { nextTick, onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import * as echarts from 'echarts'
import { api } from '../api'
import { MpoDataConfig } from './dataConfig'
import { queryParamsFromSearch } from './queryParams'
import { waitForChartLayout } from './waitChartLayout'
import { mpoEchartsBase } from './mpoEchartsHub'
import { mpoWaveDefaultRange, windowsIntersectingRange } from './waveRateAdapter'
import { buildWaveBoardFromGrain, waveChartYMax } from './waveBoardAdapter'
import { mapMpoGrainRows } from './mpoGrain'

export function usePlanWaveRate(opts: {
  trendEl: Ref<HTMLElement | null>
  lv2El: Ref<HTMLElement | null>
  wrapTrend: Ref<HTMLElement | null>
  wrapLv2: Ref<HTMLElement | null>
}) {
  const q = new URLSearchParams(location.search)
  const p = queryParamsFromSearch(location.search)
  const dr = mpoWaveDefaultRange()
  const startDate = ref(q.has('start_date') ? p.start_date : dr.start_date)
  const endDate = ref(q.has('end_date') ? p.end_date : dr.end_date)
  const orgCode = ref(p.organization_code || '')
  const orgChoices = ref<string[]>([])
  const statusHint = ref('数据集 mrp_plan_wave_rate · SQL 聚合（line_point / multi_point / head）')
  const headEmpty = ref(false)
  const kpiDisplay = ref<string | null>(null)
  const metaText = ref('')
  const periodCountLabel = ref('')
  const lv2Meta = ref('')
  const chartError = ref('')
  const loading = ref(false)
  const refreshing = ref(false)
  const skeleton = ref(true)
  const chartsHaveData = ref(false)

  let loadSeq = 0
  let trendChart: echarts.ECharts | null = null
  let lv2Chart: echarts.ECharts | null = null

  function formatPct(v: number | null | undefined) {
    if (v === null || v === undefined || Number.isNaN(v)) return '—'
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'
  }

  function beginChartLoad() {
    const wraps = [opts.wrapTrend.value, opts.wrapLv2.value].filter(Boolean) as HTMLElement[]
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
    const wraps = [opts.wrapTrend.value, opts.wrapLv2.value].filter(Boolean) as HTMLElement[]
    wraps.forEach((el) => el.classList.remove('is-skeleton', 'is-refresh'))
    refreshing.value = false
    skeleton.value = false
  }

  function disposeCharts() {
    trendChart?.dispose()
    lv2Chart?.dispose()
    trendChart = null
    lv2Chart = null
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
    const lv2El = opts.lv2El.value
    chartError.value = ''
    if (!(await waitForChartLayout(trendEl, lv2El)) || !trendEl || !lv2El) return false
    if (!trendChart || trendChart.getDom() !== trendEl) {
      trendChart?.dispose()
      trendChart = echarts.init(trendEl)
    }
    if (!lv2Chart || lv2Chart.getDom() !== lv2El) {
      lv2Chart?.dispose()
      lv2Chart = echarts.init(lv2El)
    }
    const trendRect = trendEl.getBoundingClientRect()
    const lv2Rect = lv2El.getBoundingClientRect()
    if (trendRect.width < 2 || lv2Rect.width < 2) {
      await new Promise<void>((r) => requestAnimationFrame(() => r()))
      trendChart.resize()
      lv2Chart.resize()
    }
    return true
  }

  function paint(grainRows: ReturnType<typeof mapMpoGrainRows>) {
    const view = buildWaveBoardFromGrain(grainRows)
    if (view.empty) {
      showChartError(
        grainRows.length
          ? '接口有返回但无可绘制的波动率点，请确认 report-studio 数据集 mrp_plan_wave_rate 已更新为最新 SQL'
          : '当前日期区间与组织下无波动率数据（themetis_data.mrp_business_kpi_wave_rate）',
      )
      return
    }
    const hasVolPoint = view.lv1.some((v) => v != null && !Number.isNaN(v))
    if (!hasVolPoint) {
      showChartError('有期次但无可计算的波动率点（需同窗口内连续期次，且上期总量 > 0）')
      return
    }
    headEmpty.value = false
    kpiDisplay.value = formatPct(view.kpi)
    metaText.value = view.meta
    periodCountLabel.value = `${view.periodCount}个期次 · 整体趋势`
    lv2Meta.value = `${view.lv2Count}个业务大类 · ${view.periodCount}个期次`
    if (!trendChart || !lv2Chart) {
      chartError.value = '图表未初始化'
      return
    }
    const yMin = 0
    const lv1YMax = waveChartYMax(view.lv1)
    const lv2YMax = waveChartYMax(...view.lv2Series.map((s) => s.data))
    const manyPeriods = view.periods.length > 8
    const lv2Count = view.lv2Series.length
    const lv2LegendScroll = lv2Count > 8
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
    lv2Chart.clear()
    trendChart.resize()
    trendChart.setOption(
      {
        backgroundColor: 'transparent',
        ...anim,
        grid: { left: 16, right: 28, top: 24, bottom: manyPeriods ? 40 : 8, containLabel: true },
        tooltip: { trigger: 'axis', valueFormatter: (v: number) => formatPct(v) },
        xAxis: {
          type: 'category',
          data: view.periods,
          boundaryGap: false,
          axisLabel: { ...e.axisLabel, rotate: view.periods.length > 8 ? 30 : 0 },
          axisLine: e.axisLine,
        },
        yAxis: {
          type: 'value',
          min: yMin,
          max: lv1YMax,
          axisLabel: { color: e.axisLabel.color, formatter: '{value}%' },
          splitLine: e.splitLine,
        },
        series: [
          {
            name: '波动率',
            type: 'line',
            smooth: true,
            smoothMonotone: 'x',
            connectNulls: true,
            symbol: 'circle',
            symbolSize: (val: number | null) => (val == null || Number.isNaN(val) ? 0 : 6),
            data: view.lv1,
            itemStyle: { color: e.line },
            lineStyle: { color: e.line, width: 2 },
            areaStyle: { color: e.lineArea },
          },
        ],
      },
      true,
    )

    const palette = [e.line, '#20a682', '#f0a030', '#e07a3d', '#a78bfa', '#f472b6']
    lv2Chart.resize()
    lv2Chart.setOption(
      {
        backgroundColor: 'transparent',
        ...anim,
        grid: {
          left: 16,
          right: 28,
          top: lv2Count > 1 ? (lv2LegendScroll || lv2Count > 12 ? 52 : 36) : 24,
          bottom: manyPeriods ? 40 : 8,
          containLabel: true,
        },
        legend:
          lv2Count > 1
            ? {
                type: lv2LegendScroll || lv2Count > 12 ? 'scroll' : 'plain',
                top: 0,
                left: 'center',
                width: '92%',
                textStyle: { color: e.axisLabel.color, fontSize: 11 },
                pageIconColor: e.axisLabel.color,
                pageTextStyle: { color: e.axisLabel.color },
              }
            : undefined,
        tooltip: { trigger: 'axis', valueFormatter: (v: number) => formatPct(v) },
        xAxis: {
          type: 'category',
          data: view.periods,
          boundaryGap: false,
          axisLabel: { ...e.axisLabel, rotate: view.periods.length > 8 ? 30 : 0 },
          axisLine: e.axisLine,
        },
        yAxis: {
          type: 'value',
          min: yMin,
          max: lv2YMax,
          axisLabel: { color: e.axisLabel.color, formatter: '{value}%' },
          splitLine: e.splitLine,
        },
        series: view.lv2Series.map((s, i) => ({
          name: s.name,
          type: 'line',
          smooth: true,
          smoothMonotone: 'x',
          connectNulls: true,
          symbol: 'circle',
          symbolSize: (val: number | null) => (val == null || Number.isNaN(val) ? 0 : 5),
          data: s.data,
          itemStyle: { color: palette[i % palette.length] },
          lineStyle: { color: palette[i % palette.length], width: 2 },
        })),
      },
      true,
    )
    chartsHaveData.value = true
  }

  async function loadOrgChoices() {
    const id = MpoDataConfig.datasets.wave_orgs
    if (!id) return
    try {
      const { rows } = await api.runDataset(id, {}, {})
      orgChoices.value = (rows || [])
        .map((r) => String((r as Record<string, unknown>).organization_code || '').trim())
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b))
    } catch {
      /* optional dataset */
    }
  }

  async function loadRows() {
    if (!startDate.value || !endDate.value) return
    const seq = ++loadSeq
    loading.value = true
    beginChartLoad()
    try {
      await loadOrgChoices()
      const intersecting = windowsIntersectingRange(startDate.value, endDate.value)
      if (!intersecting.length) {
        showChartError('请选择有效的开始日期和结束日期')
        return
      }
      const responses = await Promise.all(
        intersecting.map((win) => {
          const body: Record<string, string> = {
            start_date: win.start,
            end_date: win.end,
          }
          if (orgCode.value) body.organization_code = orgCode.value
          return api.runDataset(MpoDataConfig.datasets.wave, {}, body)
        }),
      )
      if (seq !== loadSeq) return
      const grainRows = responses.flatMap((res) => mapMpoGrainRows(res.rows || []))
      if (responses.some((r) => r.truncated)) statusHint.value += ' · 结果被截断'
      if (!(await ensureCharts())) {
        showChartError('图表容器未就绪，请重试查询')
        return
      }
      statusHint.value =
        `已加载 ${grainRows.length} 行（${intersecting.length} 个固定月窗）` +
        (orgCode.value ? ` · 组织 ${orgCode.value}` : ' · 全部组织')
      paint(grainRows)
    } catch (e) {
      if (seq !== loadSeq) return
      showChartError(e instanceof Error ? e.message : '加载失败')
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }

  onMounted(() => {
    void loadOrgChoices()
    void loadRows()
  })

  onBeforeUnmount(() => {
    disposeCharts()
  })

  return {
    startDate,
    endDate,
    orgCode,
    orgChoices,
    statusHint,
    headEmpty,
    kpiDisplay,
    metaText,
    periodCountLabel,
    lv2Meta,
    chartError,
    loading,
    refreshing,
    skeleton,
    chartsHaveData,
    loadRows,
  }
}