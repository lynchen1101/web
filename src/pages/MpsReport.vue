<template>
  <PageSpin ref="spinRef" :show="optionsLoading || refreshing" fill content-class="mps-page">
    <div v-if="refreshing" class="mps-refresh-progress" role="progressbar" aria-label="正在刷新数据"></div>
    <div class="mps-shell">
      <MpsHeader
        :entity="entity"
        :period="period"
        :updated-at="updatedAt"
        :active-tab="activeTab"
        :period-options="headerPeriodOptions"
        :status-text="headerStatusText"
        @update:entity="entity = $event"
        @update:period="period = $event"
        @update:active-tab="onTabChange"
        @refresh="onRefresh"
        @upload="showToast('上传数据功能待接入')"
      />

      <div v-if="optionsLoading" class="mps-card mps-placeholder">正在加载期次列表...</div>
      <div v-else-if="periodError" class="mps-card mps-placeholder">
        <p>{{ periodError }}</p>
        <button type="button" class="mps-btn-primary" @click="loadPeriodOptions">重试</button>
      </div>
      <div v-else-if="!periodReady" class="mps-card mps-placeholder">当前范围暂无可用的期次数据</div>
      <template v-else-if="activeTab === '波动率分析'">
        <div v-if="loading && !dataset" class="mps-card mps-placeholder">正在加载波动率分析数据...</div>
        <div v-else-if="error && !dataset" class="mps-card mps-placeholder">
          <p>{{ error }}</p>
          <button type="button" class="mps-btn-primary" @click="loadVolatility">重试</button>
        </div>
        <template v-else-if="dataset">
          <KpiCards :kpis="dataset.kpis" />

          <MpsAnchorNav v-model="activeVolSection" :items="volatilityAnchors" aria-label="波动率分析区块导航" />

          <section v-if="activeVolSection === 'vol-dist'" id="vol-dist" class="mps-section mps-anchor-section">
            <SectionTitle title="一、波动率分布" />
            <div class="mps-card mps-dist-card">
              <h3 class="mps-chart-title">
                波动率区间分布（{{ dataset.distributionTotal }} 条有需求物料，标注为占比）
              </h3>
              <ChartBar
                :items="distributionItems"
                :max="distributionAxis.max"
                :ticks="distributionAxis.ticks"
                :height="262"
                :view-width="1000"
                :bar-width-ratio="0.56"
                aria-label="波动率区间分布柱状图"
              />
            </div>
          </section>

          <ProductLineSection v-if="activeVolSection === 'vol-lines'" :product-lines="dataset.productLines" />

          <Top5Section
            v-if="activeVolSection === 'vol-top5'"
            :groups="dataset.topGroups"
            :entity="entity"
            :period-date="periodDate"
          />

          <DetailSection
            v-if="activeVolSection === 'vol-detail'"
            :rows="dataset.detailRows"
            :entity="entity"
            :period-date="periodDate"
            @generate-report="showToast('生成图形报告功能待接入')"
          />
        </template>
      </template>

      <PlanEffectiveness
        v-else-if="activeTab === '计划有效性'"
        :entity="entity"
        :period="periodDate"
        :refresh-key="refreshToken"
        @loading="onTabLoading"
        @loaded="onTabLoaded"
      />
      <BalanceAnalysis
        v-else-if="activeTab === '均衡性分析'"
        :entity="entity"
        :period="periodDate"
        :refresh-key="refreshToken"
        @loading="onTabLoading"
        @loaded="onTabLoaded"
      />
    </div>

    <transition name="mps-toast">
      <div v-if="toast" class="mps-toast" role="status">{{ toast }}</div>
    </transition>
  </PageSpin>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, type ComponentPublicInstance } from 'vue'
import PageSpin from '../components/PageSpin.vue'
import MpsHeader from '../mps/components/MpsHeader.vue'
import KpiCards from '../mps/components/KpiCards.vue'
import SectionTitle from '../mps/components/SectionTitle.vue'
import ChartBar, { type BarChartItem } from '../mps/components/ChartBar.vue'
import ProductLineSection from '../mps/components/ProductLineSection.vue'
import Top5Section from '../mps/components/Top5Section.vue'
import DetailSection from '../mps/components/DetailSection.vue'
import MpsAnchorNav from '../mps/components/MpsAnchorNav.vue'
import PlanEffectiveness from '../mps/components/PlanEffectiveness.vue'
import BalanceAnalysis from '../mps/components/BalanceAnalysis.vue'
import { toastMessage, showMpsToast } from '../mps/toast'
import { notifyEmbedReady } from '../embed'
import { initColumnResize } from '../mps/columnResize'
import { dateOfPeriod } from '../mps/constants'
import { parseNumber } from '../mps/calc'
import {
  fetchBalancePeriodOptions,
  fetchValidityPeriodOptions,
  fetchVolatilityAnalysisData,
  fetchVolatilityDetail,
  fetchVolatilityPeriodOptions,
  fetchVolatilityProductLines,
  fetchVolatilityProjects,
} from '../mps/mpsApi'
import { buildVolatilityDetailRows } from '../mps/volatilityDetailAdapter'
import { buildVolatilityDistribution } from '../mps/volatilityDistributionAdapter'
import { buildVolatilityKpis } from '../mps/volatilityKpiAdapter'
import { buildVolatilityProductLines } from '../mps/volatilityProductLineAdapter'
import { buildVolatilityTopGroups } from '../mps/volatilityTop5Adapter'
import type { MpsPeriodOption } from '../mps/apiTypes'
import type { MpsDataset, MpsEntity } from '../mps/types'
import '../mps/mps.css'

const DISTRIBUTION_COLORS = [
  '#1a3d7f', '#3f7bc0', '#6ea7d8', '#4f9bb5', '#d99b3c',
  '#e0a94e', '#e08a5a', '#d9776a', '#cc5b54', '#b9262e',
]

const entity = ref<MpsEntity>('cp')
const period = ref('')
const activeTab = ref('波动率分析')
const activeVolSection = ref('vol-dist')
const updatedAt = ref('')
const loading = ref(false)
const tabLoading = ref(false)
const error = ref('')
const periodError = ref('')
const optionsLoading = ref(false)
const refreshPending = ref(false)
const refreshToken = ref(0)
const dataset = ref<MpsDataset | null>(null)
const toast = toastMessage

const volatilityPeriodOptions = ref<string[]>([])
const balancePeriodOptions = ref<string[]>([])
const planPeriodOptions = ref<string[]>([])

const periodDate = computed(() => dateOfPeriod(period.value))

const refreshing = computed(() => loading.value || tabLoading.value)

const periodReady = computed(() => Boolean(periodDate.value))

const headerPeriodOptions = computed(() => {
  if (activeTab.value === '计划有效性') return planPeriodOptions.value
  if (activeTab.value === '均衡性分析') return balancePeriodOptions.value
  return volatilityPeriodOptions.value
})

const headerStatusText = computed(() => {
  if (loading.value || tabLoading.value) return '正在加载 MPS 数据...'
  return ''
})

const spinRef = ref<ComponentPublicInstance | null>(null)
const pageRef = computed(() =>
  (spinRef.value?.$el as HTMLElement | undefined)?.querySelector<HTMLElement>(':scope > .n-spin-content') ?? null,
)
let disposeColumnResize: (() => void) | undefined

onMounted(() => {
  if (pageRef.value) disposeColumnResize = initColumnResize(pageRef.value)
  requestAnimationFrame(() => notifyEmbedReady('/mps'))
})

onBeforeUnmount(() => {
  disposeColumnResize?.()
})

function onTabChange(tab: string) {
  activeTab.value = tab
  const options = tab === '计划有效性'
    ? planPeriodOptions.value
    : tab === '均衡性分析'
      ? balancePeriodOptions.value
      : volatilityPeriodOptions.value
  if (options.length && !options.includes(period.value)) {
    period.value = options[0]
  }
  pageRef.value?.scrollTo({ top: 0, behavior: 'auto' })
}

function optionsForScope(rows: MpsPeriodOption[], scope: string, ascending: boolean): string[] {
  const byDate = new Map<string, string>()
  for (const row of rows) {
    if (row.scope !== scope || !row.periodDate) continue
    byDate.set(row.periodDate, row.periodLabel || row.periodDate)
  }
  return Array.from(byDate.entries())
    .sort((a, b) => (ascending ? a[0].localeCompare(b[0]) : b[0].localeCompare(a[0])))
    .map((entry) => entry[1])
}

async function loadPeriodOptions() {
  optionsLoading.value = true
  periodError.value = ''
  try {
    const [balanceRows, volatilityRows, validityRows] = await Promise.all([
      fetchBalancePeriodOptions(entity.value).catch(() => []),
      fetchVolatilityPeriodOptions().catch(() => []),
      fetchValidityPeriodOptions().catch(() => []),
    ])
    volatilityPeriodOptions.value = optionsForScope(volatilityRows, 'volatility', false)
    balancePeriodOptions.value = optionsForScope(balanceRows, 'balance', false)
    planPeriodOptions.value = optionsForScope(validityRows, 'validity', false)
    if (
      !volatilityPeriodOptions.value.length &&
      !balancePeriodOptions.value.length &&
      !planPeriodOptions.value.length
    ) {
      periodError.value = '暂无可用期次数据'
    }
  } catch (ex) {
    volatilityPeriodOptions.value = []
    balancePeriodOptions.value = []
    planPeriodOptions.value = []
    periodError.value = ex instanceof Error ? ex.message : '加载期次列表失败'
  } finally {
    optionsLoading.value = false
  }
}

watch(entity, () => void loadPeriodOptions(), { immediate: true })

watch(
  headerPeriodOptions,
  (options) => {
    if (options.length && !options.includes(period.value)) {
      period.value = options[0]
    }
  },
  { immediate: true },
)

function nowDateTime() {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
}

async function loadVolatility() {
  if (activeTab.value !== '波动率分析' || !periodDate.value) return
  loading.value = true
  error.value = ''
  try {
    const [detailSource, projectSource, productLineSource, distributionSource] =
      await Promise.all([
        fetchVolatilityDetail(entity.value, periodDate.value).catch(() => []),
        fetchVolatilityProjects(entity.value, periodDate.value).catch(() => []),
        fetchVolatilityProductLines(entity.value, periodDate.value).catch(() => []),
        fetchVolatilityAnalysisData(entity.value, periodDate.value).catch(() => []),
      ])
    const detailRows = buildVolatilityDetailRows(detailSource, entity.value)
    const { distributionTotal, distribution } = buildVolatilityDistribution(distributionSource)
    dataset.value = {
      kpis: buildVolatilityKpis(detailSource, entity.value),
      distributionTotal,
      distribution: distribution.map((bucket, index) => ({
        ...bucket,
        color: bucket.color || DISTRIBUTION_COLORS[index % DISTRIBUTION_COLORS.length],
      })),
      distributionNote: '',
      productLines: buildVolatilityProductLines(productLineSource, entity.value),
      topGroups: buildVolatilityTopGroups(projectSource, detailRows, entity.value),
      detailRows,
      updatedAt: nowDateTime(),
    }
    updatedAt.value = dataset.value.updatedAt
  } catch (ex) {
    const message = ex instanceof Error ? ex.message : '加载波动率分析失败'
    if (!dataset.value) {
      dataset.value = null
      error.value = message
    } else {
      showToast(message)
    }
  } finally {
    loading.value = false
  }
}

watch(
  [entity, periodDate, activeTab, refreshToken],
  () => {
    if (activeTab.value === '波动率分析' && periodDate.value) {
      void loadVolatility()
    }
  },
  { immediate: true },
)

const distributionItems = computed<BarChartItem[]>(() =>
  (dataset.value?.distribution ?? []).map((bucket) => ({
    label: bucket.label,
    value: bucket.count,
    labelText: `${parseNumber(bucket.ratio).toFixed(1)}%`,
    color: bucket.color,
  })),
)

const distributionAxis = computed(() => {
  const maxValue = Math.max(1, ...(dataset.value?.distribution ?? []).map((bucket) => parseNumber(bucket.count)))
  const intervals = 8
  const rawStep = (maxValue * 1.05) / intervals
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)))
  const normalized = rawStep / magnitude
  const nice = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10
  const step = nice * magnitude
  const axisMax = Math.ceil((maxValue * 1.05) / step) * step
  const ticks: number[] = []
  for (let value = 0; value <= axisMax; value += step) ticks.push(value)
  return { max: axisMax, ticks }
})

const volatilityAnchors = [
  { id: 'vol-dist', label: '波动率分布' },
  { id: 'vol-lines', label: '各产品线' },
  { id: 'vol-top5', label: '高波动 TOP5' },
  { id: 'vol-detail', label: '波动明细' },
]

function showToast(message: string) {
  showMpsToast(message)
}

function onTabLoading(value: boolean) {
  tabLoading.value = value
  if (!value && refreshPending.value) refreshPending.value = false
}

function onTabLoaded(_value: string) {
  updatedAt.value = nowDateTime()
  if (refreshPending.value) {
    refreshPending.value = false
    showToast('数据已刷新')
  }
}

async function onRefresh() {
  if (refreshing.value) return
  if (activeTab.value === '波动率分析') {
    await loadVolatility()
    if (!error.value) showToast('数据已刷新')
    return
  }
  refreshPending.value = true
  refreshToken.value += 1
}
</script>
