<template>
  <div class="mps-module">
    <div v-if="loading && !response" class="mps-card mps-placeholder">正在加载均衡性分析数据...</div>
    <div v-else-if="error && !response" class="mps-card mps-placeholder">
      <p>{{ error }}</p>
      <button type="button" class="mps-btn-primary" @click="load">重试</button>
    </div>
    <template v-else-if="response">
    <KpiCards :kpis="kpis" />

    <MpsAnchorNav v-model="activeSection" :items="balanceAnchors" aria-label="均衡性分析区块导航" />

    <!-- 一、计划量周分布 -->
    <section v-if="activeSection === 'bal-weeks'" id="bal-weeks" class="mps-section mps-anchor-section">
      <SectionTitle title="一、计划量周分布" />
      <div class="mps-card mps-dist-card">
        <h3 class="mps-chart-title">按自然周的计划量分布（件，标注为占比，颜色区分月份）</h3>
        <ChartBar
          :items="weekBars"
          :max="weekMax"
          :ticks="weekTicks"
          :format-tick="fmtInt"
          :height="300"
          :view-width="1000"
          :bar-width-ratio="0.5"
          aria-label="按自然周的计划量分布柱状图"
        />
      </div>

      <div class="mps-card mps-balance-month-card">
        <h3 class="mps-panel-title">三个月计划量（完整口径，含周桶/月桶归集）</h3>
        <div class="mps-table-scroll">
          <table class="mps-table mps-month-table">
            <thead>
              <tr>
                <th class="align-left">月份</th>
                <th>计划量(调整后)</th>
                <th>占三月比</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in monthPaged" :key="row.month">
                <td class="align-left mps-bold">{{ row.month }}</td>
                <td>{{ fmtInt(row.value) }}</td>
                <td>{{ row.share }}</td>
              </tr>
              <tr class="mps-total-row">
                <td class="align-left mps-bold">合计</td>
                <td class="mps-bold">{{ fmtInt(monthTotalRow.value) }}</td>
                <td class="mps-bold">{{ monthTotalRow.share }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="mps-table-footer">
          <span>共 {{ monthTotal }} 条</span>
          <MpsPagination
            :page="monthPage"
            :page-size="monthPageSize"
            :total="monthTotal"
            @update:page="monthPage = $event"
            @update:page-size="monthPageSize = $event"
          />
        </div>
      </div>
    </section>

    <!-- 二、项目级均衡性 -->
    <section v-if="activeSection === 'bal-projects'" id="bal-projects" class="mps-section mps-anchor-section">
      <SectionTitle title="二、项目级均衡性" />
      <h3 class="mps-table-title">评级分布</h3>
      <div class="mps-card mps-rating-card">
        <h3 class="mps-chart-title">项目评级分布（个）</h3>
        <HBarChart
          :items="ratingBars"
          :max="ratingMax"
          :ticks="ratingTicks"
          :view-width="1000"
          :row-height="36"
          aria-label="项目评级分布横向条形图"
        />
      </div>

      <h3 class="mps-table-title">项目明细（按四周总量降序，前 60）</h3>
      <div class="mps-table-card">
        <div class="mps-table-scroll">
          <table class="mps-table mps-balance-table">
            <thead>
              <tr>
                <th>项目号</th>
                <th>主计划员</th>
                <th>编码数</th>
                <th>四周总量</th>
                <th>W1</th>
                <th>W2</th>
                <th>W3</th>
                <th>W4</th>
                <th>分布</th>
                <th>峰值周占比</th>
                <th>峰谷比</th>
                <th>空周</th>
                <th>均衡率</th>
                <th>评级</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in projectPaged" :key="row.project">
                <td class="mps-project-code">{{ row.project }}</td>
                <td>{{ row.planner }}</td>
                <td>{{ row.codeCount }}</td>
                <td>{{ fmtInt(row.total4w) }}</td>
                <td v-for="(value, index) in row.weeks" :key="index">{{ value ? fmtInt(value) : '0' }}</td>
                <td>
                  <MiniBars :values="row.weeks" mode="single" color="#7ba7e8" />
                </td>
                <td>{{ row.peakShare }}</td>
                <td>{{ row.peakRatio }}</td>
                <td>{{ row.emptyWeeks }}</td>
                <td>{{ row.balanceRate.toFixed(1) }}%</td>
                <td>
                  <span class="mps-rating-pill" :class="ratingClass(row.grade)">{{ row.grade }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="mps-table-footer">
          <span>共 {{ projectTotal }} 条</span>
          <MpsPagination
            :page="projectPage"
            :page-size="projectPageSize"
            :total="projectTotal"
            @update:page="projectPage = $event"
            @update:page-size="projectPageSize = $event"
          />
        </div>
      </div>
    </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ChartBar, { type BarChartItem } from './ChartBar.vue'
import HBarChart, { type HBarItem } from './HBarChart.vue'
import KpiCards from './KpiCards.vue'
import MpsAnchorNav from './MpsAnchorNav.vue'
import MpsPagination from './MpsPagination.vue'
import MiniBars from './MiniBars.vue'
import SectionTitle from './SectionTitle.vue'
import { fmtInt, parseNullableNumber, parseNumber } from '../calc'
import { usePagination } from '../usePagination'
import { fetchBalanceAnalysisData, fetchBalancePeriodOptions, fetchBalanceProjects } from '../mpsApi'
import { buildBalanceResponse } from '../balanceAdapter'
import { showMpsToast } from '../toast'
import { toKpiItem, type MpsBalanceResponse } from '../apiTypes'
import type { KpiItem, MpsEntity } from '../types'

const props = defineProps<{ entity: MpsEntity; period: string; refreshKey?: number }>()
const emit = defineEmits<{
  (event: 'loading', value: boolean): void
  (event: 'loaded', value: string): void
}>()

const WEEK_COLORS = ['#2563eb', '#0e8fa3', '#0e8fa3', '#0e8fa3', '#0e8fa3', '#1e8e4f', '#1e8e4f', '#1e8e4f']
const RATING_COLORS = ['#1e9e5a', '#2f6fed', '#f0a020', '#e0483e']

const response = ref<MpsBalanceResponse | null>(null)
const loading = ref(false)
const error = ref('')

const activeSection = ref('bal-weeks')

const balanceAnchors = [
  { id: 'bal-weeks', label: '计划量周分布' },
  { id: 'bal-projects', label: '项目级均衡性' },
]

const kpis = computed<KpiItem[]>(() => (response.value?.kpi ?? []).map(toKpiItem))

const monthRows = computed(() =>
  (response.value?.monthlyTable ?? []).map((row) => ({
    month: row.month,
    value: row.value,
    share: `${parseNumber(row.share).toFixed(1)}%`,
  })),
)
const monthTotalRow = computed(() => ({
  value: response.value?.monthlyTotal?.value ?? 0,
  share: `${parseNumber(response.value?.monthlyTotal?.share).toFixed(1)}%`,
}))

const {
  page: monthPage,
  pageSize: monthPageSize,
  total: monthTotal,
  paged: monthPaged,
} = usePagination(monthRows)

interface BalanceProjectView {
  project: string
  planner: string
  codeCount: number
  total4w: number
  weeks: [number, number, number, number]
  peakShare: string
  peakRatio: string
  emptyWeeks: number
  balanceRate: number
  grade: string
}

const projectRows = computed<BalanceProjectView[]>(() =>
  (response.value?.projectRows ?? []).map((row) => {
    const weeks = row.weeks ?? []
    return {
      project: row.project,
      planner: row.planner,
      codeCount: row.codeCount,
      total4w: row.total4w,
      weeks: [weeks[0] ?? 0, weeks[1] ?? 0, weeks[2] ?? 0, weeks[3] ?? 0],
      peakShare: `${parseNumber(row.peakShare).toFixed(1)}%`,
      peakRatio: parseNullableNumber(row.peakRatio) == null ? '—' : parseNullableNumber(row.peakRatio)!.toFixed(2),
      emptyWeeks: row.emptyWeeks,
      balanceRate: parseNumber(row.balanceRate),
      grade: row.grade,
    }
  }),
)
const {
  page: projectPage,
  pageSize: projectPageSize,
  total: projectTotal,
  paged: projectPaged,
} = usePagination(projectRows)

const weekBars = computed<BarChartItem[]>(() =>
  (response.value?.weeklyDistribution ?? []).map((week, index) => ({
    label: week.label,
    value: parseNumber(week.value),
    labelText: `${parseNumber(week.share).toFixed(1)}%`,
    color: week.color || WEEK_COLORS[index % WEEK_COLORS.length],
  })),
)

function niceAxis(values: number[]) {
  const max = Math.max(1, ...values)
  const rawStep = (max * 1.1) / 5
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)))
  const normalized = rawStep / magnitude
  const nice = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10
  const step = nice * magnitude
  const axisMax = Math.ceil((max * 1.1) / step) * step
  const ticks: number[] = []
  for (let value = 0; value <= axisMax; value += step) ticks.push(value)
  return { max: axisMax, ticks }
}

const weekAxis = computed(() => niceAxis(weekBars.value.map((item) => item.value)))
const weekMax = computed(() => weekAxis.value.max)
const weekTicks = computed(() => weekAxis.value.ticks)

const ratingBars = computed<HBarItem[]>(() =>
  (response.value?.ratingDistribution ?? []).map((item, index) => ({
    label: item.label,
    value: parseNumber(item.value),
    color: item.color || RATING_COLORS[index % RATING_COLORS.length],
  })),
)
const ratingAxis = computed(() => niceAxis(ratingBars.value.map((item) => item.value)))
const ratingMax = computed(() => ratingAxis.value.max)
const ratingTicks = computed(() => ratingAxis.value.ticks)

async function load() {
  if (!props.period) return
  loading.value = true
  emit('loading', true)
  error.value = ''
  try {
    const [analysisRows, projectRows, periodOptions] = await Promise.all([
      fetchBalanceAnalysisData(props.entity, props.period),
      fetchBalanceProjects(props.entity, props.period),
      fetchBalancePeriodOptions(props.entity).catch(() => []),
    ])
    const periodDates = Array.from(new Set(periodOptions.map((option) => option.periodDate)))
      .filter((date) => date && date < props.period)
      .sort()
    const previousPeriod = periodDates[periodDates.length - 1] || ''
    const previousProjectRows = previousPeriod
      ? await fetchBalanceProjects(props.entity, previousPeriod).catch(() => [])
      : []
    const data = buildBalanceResponse({
      analysisRows,
      projectRows,
      previousProjectRows,
      entity: props.entity,
      period: props.period,
    })
    response.value = data
    emit('loaded', data.updatedAt ?? '')
  } catch (ex) {
    const message = ex instanceof Error ? ex.message : '加载均衡性分析失败'
    if (!response.value) {
      response.value = null
      error.value = message
    } else {
      showMpsToast(message)
    }
  } finally {
    loading.value = false
    emit('loading', false)
  }
}

watch([() => props.entity, () => props.period, () => props.refreshKey], () => void load(), { immediate: true })

function ratingClass(grade: string) {
  switch (grade) {
    case '优':
      return 'is-a'
    case '良':
      return 'is-b'
    case '一般':
      return 'is-c'
    default:
      return 'is-d'
  }
}
</script>
