import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, type Ref } from 'vue'
import * as echarts from 'echarts'
import { api } from '../api'
import { MpoDataConfig } from './dataConfig'
import { queryParamsFromSearch } from './queryParams'
import { waitForChartLayout } from './waitChartLayout'
import { buildManualRpBoardFromGrain, type ManualRpMonthRow } from './manualRpBoardAdapter'
import { mapMpoGrainRows } from './mpoGrain'
import { mrpAccuracyUniquePeriodOptions } from './mrpAccuracyAdapter'

export function useManualRp(opts: {
  chartEl: Ref<HTMLElement | null>
  wrapEl: Ref<HTMLElement | null>
}) {
  const p = queryParamsFromSearch(location.search)
  const periodCode = ref(p.planning_period_code || '')
  const periodOptions = ref<Array<{ code: string; start: string; end: string }>>([])
  const periodMeta = ref<Record<string, { start: string; end: string }>>({})
  const orgCode = ref(p.organization_code || '')
  const orgChoices = ref<string[]>([])
  const statusHint = ref(
    '期次：数据集 mpo_manual_rp_periods；看板：数据集 mpo_manual_rp_stat（SQL 聚合 month_stat / head）',
  )
  const headEmpty = ref(false)
  const kpiDisplay = ref<string | null>(null)
  const metaText = ref('')
  const tableRows = shallowRef<ManualRpMonthRow[]>([])
  const chartError = ref('')
  const loading = ref(false)
  const refreshing = ref(false)
  const skeleton = ref(true)
  const chartsHaveData = ref(false)

  let loadSeq = 0
  let barChart: echarts.ECharts | null = null

  function displayStartEnd() {
    const meta = periodMeta.value[periodCode.value] || { start: '', end: '' }
    return { start: meta.start || '-', end: meta.end || '-' }
  }

  function dateRangeParams() {
    const meta = periodMeta.value[periodCode.value] || { start: '', end: '' }
    return { start_date: meta.start, end_date: meta.end }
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
    chartError.value = message
    headEmpty.value = true
    kpiDisplay.value = null
    metaText.value = ''
    tableRows.value = []
    disposeChart()
  }

  async function ensureChart() {
    const el = opts.chartEl.value
    chartError.value = ''
    if (!(await waitForChartLayout(el)) || !el) return false
    if (!barChart || barChart.getDom() !== el) {
      barChart?.dispose()
      barChart = echarts.init(el)
    }
    const rect = el.getBoundingClientRect()
    if (rect.width < 2) {
      await new Promise<void>((r) => requestAnimationFrame(() => r()))
      barChart.resize()
    }
    return true
  }

  function niceAxisInterval(max: number) {
    if (max <= 10) return 2
    const rough = max / 5
    const pow = Math.pow(10, Math.floor(Math.log10(rough)))
    const n = rough / pow
    const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10
    return step * pow
  }

  function paint(grainRows: ReturnType<typeof mapMpoGrainRows>) {
    const view = buildManualRpBoardFromGrain(grainRows)
    if (view.empty) {
      showChartError('当前期次与组织下无手工 PR 数据')
      return
    }
    headEmpty.value = false
    kpiDisplay.value = view.kpiLines.toLocaleString('en-US')
    metaText.value = view.meta
    tableRows.value = view.monthly
    if (!barChart) {
      chartError.value = '图表未初始化'
      return
    }
    endChartLoad()
    barChart.clear()
    const interval = niceAxisInterval(view.chart.max)
    const dayCount = view.chart.dayCount ?? view.chart.categories.length
    const labelRotate = dayCount > 14 ? 45 : 0
    const bottom = dayCount > 14 ? 48 : 8
    const dataZoom =
      dayCount > 45
        ? [{ type: 'inside' }, { type: 'slider', height: 18, bottom: 4 }]
        : undefined
    barChart.resize()
    barChart.setOption(
      {
        backgroundColor: 'transparent',
        animation: true,
        animationDuration: 420,
        grid: { left: 12, right: 24, top: 24, bottom, containLabel: true },
        ...(dataZoom ? { dataZoom } : {}),
        tooltip: {
          trigger: 'axis',
          valueFormatter: (v: number) => Number(v).toLocaleString('en-US'),
        },
        xAxis: {
          type: 'category',
          data: view.chart.categories,
          axisLabel: { color: '#8c9ab5', fontSize: 11, rotate: labelRotate },
          axisLine: { lineStyle: { color: 'rgba(140, 154, 181, 0.25)' } },
        },
        yAxis: {
          type: 'value',
          min: 0,
          max: view.chart.max,
          interval,
          axisLabel: {
            color: '#8c9ab5',
            formatter: (v: number) => Number(v).toLocaleString('en-US'),
          },
          splitLine: { lineStyle: { color: 'rgba(140, 154, 181, 0.15)' } },
        },
        series: [
          {
            name: '申请行数',
            type: 'bar',
            data: view.chart.data,
            barMaxWidth: 28,
            itemStyle: { color: '#4da3ff', borderRadius: [3, 3, 0, 0] },
          },
        ],
      },
      true,
    )
    chartsHaveData.value = true
  }

  function runBody() {
    const dates = dateRangeParams()
    const body: Record<string, string> = {
      planning_period_code: periodCode.value,
      start_date: dates.start_date,
      end_date: dates.end_date,
    }
    if (orgCode.value) body.organization_code = orgCode.value
    return body
  }

  async function loadPeriodMeta() {
    const id = MpoDataConfig.datasets.manual_rp_periods
    if (!id) return false
    const res = await api.runDataset(id, {}, {})
    const periods = mrpAccuracyUniquePeriodOptions(res.rows || [])
    periodMeta.value = {}
    periods.forEach((item) => {
      periodMeta.value[item.code] = { start: item.start, end: item.end }
    })
    periodOptions.value = periods
    if (!periods.length) {
      periodCode.value = ''
      return false
    }
    const codes = periods.map((item) => item.code)
    if (!codes.includes(periodCode.value)) periodCode.value = codes[0]
    return true
  }

  async function loadOrgChoicesForPeriod() {
    if (!periodCode.value) return
    const id = MpoDataConfig.datasets.manual_rp_orgs
    if (!id) return
    try {
      const res = await api.runDataset(id, {}, { planning_period_code: periodCode.value })
      const codes = (res.rows || [])
        .map((r) => String(r.organization_code || '').trim())
        .filter(Boolean)
      orgChoices.value = [...new Set(codes)].sort()
    } catch {
      orgChoices.value = []
    }
  }

  async function loadRows(opts?: { refreshOrgChoices?: boolean }) {
    const seq = ++loadSeq
    if (!periodCode.value) {
      statusHint.value = '请先选择期次'
      return
    }
    const dates = dateRangeParams()
    if (!dates.start_date || !dates.end_date) {
      statusHint.value = '期次缺少开始/结束日期'
      return
    }
    loading.value = true
    beginChartLoad()
    try {
      if (opts?.refreshOrgChoices) {
        await loadOrgChoicesForPeriod()
      } else if (!orgChoices.value.length) {
        await loadOrgChoicesForPeriod()
      }
      const res = await api.runDataset(MpoDataConfig.datasets.manual_rp, {}, runBody())
      if (seq !== loadSeq) return
      const grainRows = mapMpoGrainRows(res.rows || [])
      if (!(await ensureChart())) {
        showChartError('图表容器未就绪，请重试查询')
        return
      }
      paint(grainRows)
      const span = `${dates.start_date}–${dates.end_date}`
      statusHint.value =
        `已加载 ${grainRows.length} 行聚合结果 · 期次 ${periodCode.value} · ${span}` +
        (orgCode.value ? ` · 组织 ${orgCode.value}` : ' · 全部组织') +
        (res.truncated ? ' · 结果被截断' : '')
    } catch (e) {
      if (seq !== loadSeq) return
      showChartError(e instanceof Error ? e.message : '加载失败')
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }

  async function onPeriodChange() {
    loadSeq++
    const prevOrg = orgCode.value
    orgChoices.value = []
    await loadOrgChoicesForPeriod()
    orgCode.value = prevOrg && orgChoices.value.includes(prevOrg) ? prevOrg : ''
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

  onMounted(() => void boot())
  onBeforeUnmount(() => disposeChart())

  return {
    periodCode,
    periodOptions,
    orgCode,
    orgChoices,
    statusHint,
    headEmpty,
    kpiDisplay,
    metaText,
    tableRows,
    chartError,
    loading,
    refreshing,
    skeleton,
    chartsHaveData,
    displayStartEnd,
    loadRows,
    onPeriodChange,
  }
}