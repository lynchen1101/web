import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, type Ref } from 'vue'
import * as echarts from 'echarts'
import { api } from '../api'
import { MpoDataConfig } from './dataConfig'
import { mpoPrDefaultRange } from './mpoPrDateDefaults'
import { queryParamsFromSearch } from './queryParams'
import { waitForChartLayout } from './waitChartLayout'
import { mpoEchartsBase } from './mpoEchartsHub'
import {
  commitAchieveBuildDashboard,
  commitAchieveOrganizationOptions,
  mapDeliveryCompleteRow,
  type DeliveryCompleteRow,
} from './commitAchieveAdapter'

export function useCommitAchieve(opts: {
  chartEl: Ref<HTMLElement | null>
  wrapEl: Ref<HTMLElement | null>
  demoSeedOnly?: Ref<boolean>
}) {
  const q = new URLSearchParams(location.search)
  const p = queryParamsFromSearch(location.search)
  const dr = mpoPrDefaultRange()
  const startDate = ref(q.has('start_date') ? p.start_date : dr.start_date)
  const endDate = ref(q.has('end_date') ? p.end_date : dr.end_date)
  const orgCode = ref(p.organization_code || '')
  const orgChoices = ref<string[]>([])
  const statusHint = ref(
    '数据集 mpo_commit_achieve_rate · 表 themetis_data.mrp_business_delivery_complete_rate',
  )
  const headEmpty = ref(false)
  const kpiDisplay = ref<string | null>(null)
  const metaText = ref('')
  const topItems = shallowRef<Array<{ name: string; value: number | null }>>([])
  const chartError = ref('')
  const loading = ref(false)
  const refreshing = ref(false)
  const skeleton = ref(true)
  const chartsHaveData = ref(false)

  let detailRows: DeliveryCompleteRow[] = []
  let loadSeq = 0
  let barChart: echarts.ECharts | null = null

  function formatPct(v: number | null | undefined) {
    if (v == null || Number.isNaN(v)) return '—'
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'
  }

  function thresholdColor(value: number | null) {
    if (value == null) return '#8c9ab5'
    if (value >= 90) return '#22c55e'
    if (value >= 70) return '#f5b400'
    if (value >= 30) return '#f08a24'
    return '#d9363e'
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
    topItems.value = []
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

  function paint() {
    const view = commitAchieveBuildDashboard(detailRows, {
      startDate: startDate.value,
      endDate: endDate.value,
      organizationCode: orgCode.value,
    })
    if (view.empty) {
      showChartError('当前日期区间与组织下无承诺达成率数据')
      return
    }
    chartError.value = ''
    headEmpty.value = false
    kpiDisplay.value = formatPct(view.kpi)
    metaText.value = view.meta
    topItems.value = view.top
    if (!barChart) {
      chartError.value = '图表未初始化'
      return
    }
    endChartLoad()
    barChart.clear()
    const e = mpoEchartsBase()
    const anim = {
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
        grid: { left: 12, right: 24, top: 24, bottom: view.chart.categories.length > 12 ? 40 : 8, containLabel: true },
        tooltip: { trigger: 'axis', valueFormatter: (v: number) => formatPct(v) },
        xAxis: {
          type: 'category',
          data: view.chart.categories,
          axisLabel: {
            ...e.axisLabel,
            rotate: view.chart.categories.length > 12 ? 30 : 0,
          },
          axisLine: e.axisLine,
        },
        yAxis: {
          type: 'value',
          min: view.chart.min,
          max: view.chart.max,
          axisLabel: { color: e.axisLabel.color, formatter: '{value}%' },
          splitLine: e.splitLine,
        },
        series: [
          {
            name: '达成率',
            type: 'bar',
            data: view.chart.data,
            barMaxWidth: 18,
            itemStyle: { color: e.bar },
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
    if (opts.demoSeedOnly?.value) body.demo_seed_only = '1'
    return body
  }

  async function loadOrgChoices() {
    if (!MpoDataConfig.datasets.commit_orgs) return
    try {
      const res = await api.runDataset(MpoDataConfig.datasets.commit_orgs, {}, {})
      const codes = (res.rows || [])
        .map((r) => String(r.organization_code || '').trim())
        .filter(Boolean)
      if (codes.length) orgChoices.value = [...new Set(codes)].sort()
    } catch {
      /* optional dataset */
    }
  }

  async function loadRows() {
    const seq = ++loadSeq
    loading.value = true
    beginChartLoad()
    try {
      await loadOrgChoices()
      const res = await api.runDataset(MpoDataConfig.datasets.commit, {}, runBody())
      if (seq !== loadSeq) return
      detailRows = (res.rows || []).map(mapDeliveryCompleteRow)
      const extra = commitAchieveOrganizationOptions(detailRows)
      if (extra.length) {
        orgChoices.value = [...new Set([...orgChoices.value, ...extra])].sort()
      }
      await nextTick()
      if (!(await ensureChart())) {
        showChartError('图表容器未就绪，请重试查询')
        return
      }
      paint()
      statusHint.value =
        `已加载 ${detailRows.length} 行 · ${startDate.value}–${endDate.value}` +
        (orgCode.value ? ` · 组织 ${orgCode.value}` : ' · 全部组织')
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
    topItems,
    chartError,
    loading,
    refreshing,
    skeleton,
    chartsHaveData,
    loadRows,
    thresholdColor,
    formatPct,
  }
}