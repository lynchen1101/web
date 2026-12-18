import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, type Ref } from 'vue'
import * as echarts from 'echarts'
import { api } from '../api'
import { MpoDataConfig } from './dataConfig'
import { mpoPrDefaultRange } from './mpoPrDateDefaults'
import { queryParamsFromSearch } from './queryParams'
import { waitForChartLayout } from './waitChartLayout'
import type { GrainRow } from './prReleaseAdapter'
import {
  mapUrgentGrainRow,
  urgentBuildPayload,
  urgentSpecTotalCount,
  type UrgentDetailRow,
  type UrgentMonthSpec,
} from './urgentAdapter'

export const URGENT_PAGE_SIZES = [20, 50, 100, 200] as const

export function useUrgent(opts: {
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
  const statusHint = ref('数据集 mpo_urgent_qty · 按月统计加料单据条数')
  const headEmpty = ref(false)
  const kpiDisplay = ref<string | null>(null)
  const metaText = ref('')
  const totalRowsMeta = ref('')
  const chartError = ref('')
  const loading = ref(false)
  const refreshing = ref(false)
  const skeleton = ref(true)
  const chartsHaveData = ref(false)

  const specs = shallowRef<UrgentMonthSpec[]>([])
  const detailRows = shallowRef<UrgentDetailRow[]>([])
  const selectedMonth = ref('12月')
  const page = ref(1)
  const pageSize = ref(20)

  let loadSeq = 0
  let barChart: echarts.ECharts | null = null

  const specByName = computed(() => Object.fromEntries(specs.value.map((s) => [s.name, s])))

  const monthTabs = computed(() => ['全部', ...specs.value.map((s) => s.name)])

  const filteredDetail = computed(() =>
    selectedMonth.value === '全部'
      ? detailRows.value
      : detailRows.value.filter((row) => row.month === selectedMonth.value),
  )

  const totalPages = computed(() => Math.max(1, Math.ceil(filteredDetail.value.length / pageSize.value)))

  const pagedDetail = computed(() => {
    const pages = totalPages.value
    const current = page.value > pages ? pages : page.value
    const start = (current - 1) * pageSize.value
    return filteredDetail.value.slice(start, start + pageSize.value)
  })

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
    totalRowsMeta.value = ''
    specs.value = []
    detailRows.value = []
    disposeChart()
  }

  function bindChartClick() {
    if (!barChart) return
    barChart.off('click')
    barChart.on('click', (params) => {
      const name = String(params.name || '')
      if (!specByName.value[name]) return
      selectedMonth.value = name
      page.value = 1
    })
  }

  function paintChart(payload: ReturnType<typeof urgentBuildPayload>) {
    if (!barChart) {
      chartError.value = '图表未初始化'
      return
    }
    endChartLoad()
    const byName = Object.fromEntries(payload.specs.map((s) => [s.name, s]))
    barChart.resize()
    barChart.setOption(
      {
        backgroundColor: 'transparent',
        animation: true,
        animationDuration: 420,
        animationEasing: 'cubicOut',
        grid: { left: 12, right: 24, top: 24, bottom: 8, containLabel: true },
        tooltip: {
          trigger: 'axis',
          formatter(params: unknown) {
            const item = Array.isArray(params) ? params[0] : (params as { name?: string })
            const spec = byName[String(item?.name ?? '')]
            if (!spec) return ''
            return (
              `${item?.name}<br/>${item?.name}：${spec.count}条<br/>${spec.planners}位计划员 · 点击查看明细`
            )
          },
        },
        xAxis: {
          type: 'category',
          data: payload.specs.map((s) => s.name),
          axisLabel: { color: '#8c9ab5', fontSize: 11 },
          axisLine: { lineStyle: { color: 'rgba(140, 154, 181, 0.25)' } },
        },
        yAxis: {
          type: 'value',
          min: 0,
          max: payload.chartMax,
          axisLabel: { color: '#8c9ab5', formatter: (v: number) => Number(v).toLocaleString('en-US') },
          splitLine: { lineStyle: { color: 'rgba(140, 154, 181, 0.15)' } },
        },
        series: [
          {
            name: '加料单据条数',
            type: 'bar',
            data: payload.specs.map((s) => s.count),
            barMaxWidth: 42,
            cursor: 'pointer',
            itemStyle: { color: '#4da3ff' },
          },
        ],
      },
      true,
    )
    chartsHaveData.value = true
    chartError.value = ''
  }

  function applyRows(rows: GrainRow[]) {
    const payload = urgentBuildPayload(rows)
    if (payload.empty) {
      showChartError('当前日期区间与组织下无急单数量数据')
      return
    }
    headEmpty.value = false
    kpiDisplay.value = payload.kpi
    metaText.value = payload.meta
    specs.value = payload.specs
    detailRows.value = payload.detail
    totalRowsMeta.value = urgentSpecTotalCount(payload.specs).toLocaleString('en-US')
    selectedMonth.value = payload.specs.length ? payload.specs[payload.specs.length - 1].name : '12月'
    page.value = 1
    bindChartClick()
    paintChart(payload)
  }

  async function ensureChart() {
    const el = opts.chartEl.value
    chartError.value = ''
    if (!(await waitForChartLayout(el)) || !el) return false
    if (!barChart || barChart.getDom() !== el) {
      barChart?.dispose()
      barChart = echarts.init(el)
      bindChartClick()
    }
    const rect = el.getBoundingClientRect()
    if (rect.width < 2) {
      await new Promise<void>((r) => requestAnimationFrame(() => r()))
      barChart!.resize()
    }
    return true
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

  function setMonth(month: string) {
    selectedMonth.value = month
    page.value = 1
  }

  function prevPage() {
    if (page.value > 1) page.value--
  }

  function nextPage() {
    if (page.value < totalPages.value) page.value++
  }

  function onPageSizeChange(size: number) {
    pageSize.value = size
    page.value = 1
  }

  async function loadRows() {
    const seq = ++loadSeq
    loading.value = true
    beginChartLoad()
    try {
      const res = await api.runDataset(MpoDataConfig.datasets.urgent, {}, runBody())
      if (seq !== loadSeq) return
      const rows = (res.rows || []).map((r) => mapUrgentGrainRow(r as Record<string, unknown>))
      if (!(await ensureChart())) return
      applyRows(rows)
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
    totalRowsMeta,
    chartError,
    loading,
    refreshing,
    skeleton,
    chartsHaveData,
    monthTabs,
    selectedMonth,
    filteredDetail,
    pagedDetail,
    totalPages,
    page,
    pageSize,
    loadRows,
    setMonth,
    prevPage,
    nextPage,
    onPageSizeChange,
  }
}