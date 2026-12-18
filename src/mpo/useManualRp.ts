import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, type Ref } from 'vue'
import * as echarts from 'echarts'
import { api } from '../api'
import { MpoDataConfig } from './dataConfig'
import { mpoPrDefaultRange } from './mpoPrDateDefaults'
import { queryParamsFromSearch } from './queryParams'
import { waitForChartLayout } from './waitChartLayout'
import {
  manualRpBuildDashboard,
  manualRpOrganizationOptions,
  mapManualRpRow,
  type ManualRpMonthRow,
  type ManualRpRow,
} from './manualRpAdapter'

export function useManualRp(opts: {
  chartEl: Ref<HTMLElement | null>
  wrapEl: Ref<HTMLElement | null>
}) {
  const q = new URLSearchParams(location.search)
  const p = queryParamsFromSearch(location.search)
  const dr = mpoPrDefaultRange()
  const startDate = ref(q.has('start_date') ? p.start_date : dr.start_date)
  const endDate = ref(q.has('end_date') ? p.end_date : dr.end_date)
  const orgCode = ref(p.organization_code || '')
  const orgChoices = ref<string[]>([])
  const statusHint = ref('数据集 mpo_manual_rp_stat · 表 themetis_data.mrp_suggest_pr_detail_t')
  const headEmpty = ref(false)
  const kpiDisplay = ref<string | null>(null)
  const metaText = ref('')
  const tableRows = shallowRef<ManualRpMonthRow[]>([])
  const chartError = ref('')
  const loading = ref(false)
  const refreshing = ref(false)
  const skeleton = ref(true)
  const chartsHaveData = ref(false)

  let detailRows: ManualRpRow[] = []
  let loadSeq = 0
  let barChart: echarts.ECharts | null = null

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

  function paint() {
    const view = manualRpBuildDashboard(detailRows, {
      startDate: startDate.value,
      endDate: endDate.value,
    })
    if (view.empty && !detailRows.length) {
      showChartError('当前日期区间与组织下无手工 RP 数据')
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
    barChart.resize()
    barChart.setOption(
      {
        backgroundColor: 'transparent',
        animation: true,
        animationDuration: 420,
        grid: { left: 12, right: 24, top: 24, bottom: 8, containLabel: true },
        tooltip: {
          trigger: 'axis',
          valueFormatter: (v: number) => Number(v).toLocaleString('en-US'),
        },
        xAxis: {
          type: 'category',
          data: view.chart.categories,
          axisLabel: { color: '#8c9ab5', fontSize: 11 },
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
    const body: Record<string, string> = {
      start_date: startDate.value,
      end_date: endDate.value,
    }
    if (orgCode.value) body.organization_code = orgCode.value
    return body
  }

  async function loadOrgChoices() {
    const id = MpoDataConfig.datasets.manual_rp_orgs
    if (!id) return
    try {
      const res = await api.runDataset(id, {}, {})
      const codes = (res.rows || [])
        .map((r) => String(r.organization_code || '').trim())
        .filter(Boolean)
      if (codes.length) orgChoices.value = [...new Set(codes)].sort()
    } catch {
      /* optional */
    }
  }

  async function loadRows() {
    const seq = ++loadSeq
    loading.value = true
    beginChartLoad()
    try {
      await loadOrgChoices()
      const res = await api.runDataset(MpoDataConfig.datasets.manual_rp, {}, runBody())
      if (seq !== loadSeq) return
      detailRows = (res.rows || []).map((r) => mapManualRpRow(r as Record<string, unknown>))
      const extra = manualRpOrganizationOptions(detailRows)
      if (extra.length) {
        orgChoices.value = [...new Set([...orgChoices.value, ...extra])].sort()
      }
      if (!(await ensureChart())) {
        showChartError('图表容器未就绪，请重试查询')
        return
      }
      paint()
    } catch (e) {
      if (seq !== loadSeq) return
      showChartError(e instanceof Error ? e.message : '加载失败')
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }

  onMounted(() => loadRows())
  onBeforeUnmount(() => disposeChart())

  return {
    startDate,
    endDate,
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
    loadRows,
  }
}