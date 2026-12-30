<template>
  <div class="mps-module">
    <div v-if="loading && !response" class="mps-card mps-placeholder">正在加载计划有效性数据...</div>
    <div v-else-if="error && !response" class="mps-card mps-placeholder">
      <p>{{ error }}</p>
      <button type="button" class="mps-btn-primary" @click="load">重试</button>
    </div>
    <template v-else-if="response">
    <div class="mps-plan-kpis">
      <article v-for="(item, index) in kpiCards" :key="item.key" class="mps-plan-kpi" :class="kpiToneClass(item)">
        <span class="mps-plan-kpi-tag" :class="{ 'is-placeholder': !item.tag }" :aria-hidden="!item.tag ? 'true' : undefined">
          {{ item.tag || ' ' }}
        </span>
        <div class="mps-plan-kpi-value" :class="kpiToneClass(item)">{{ item.value }}</div>
        <div class="mps-plan-kpi-label">{{ item.label }}</div>
        <div class="mps-plan-kpi-hint">{{ item.hint || item.delta || '' }}</div>
      </article>
    </div>

    <MpsAnchorNav v-model="activeSection" :items="planAnchors" aria-label="计划有效性区块导航" />

    <!-- 一、分周计划摆放对比 -->
    <section v-if="activeSection === 'eff-weekly'" id="eff-weekly" class="mps-section mps-anchor-section">
      <SectionTitle :title="`一、分周计划摆放对比（${entityLabel}）`" />
      <div class="mps-card mps-chart-panel">
        <h3 class="mps-panel-title">各周计划量与累计量</h3>
        <ComboBarLine
          :labels="PLAN_WEEK_LABELS"
          :sub-labels="PLAN_WEEK_SUBS"
          :bars="planBars"
          :lines="planLines"
          :left-axis="planLeftAxis"
          :right-axis="planRightAxis"
          :bar-label-format="wanFormat"
          left-title="当期计划量"
          right-title="累计量（有效对比区间）"
          :height="340"
          aria-label="各周计划量与累计量组合图"
        />
      </div>
    </section>

    <!-- 二、有效性分布与问题类型 -->
    <section v-if="activeSection === 'eff-dist'" id="eff-dist" class="mps-section mps-anchor-section">
      <SectionTitle title="二、有效性分布与问题类型" />
      <div class="mps-plan-two-col">
        <article class="mps-card mps-chart-panel">
          <h3 class="mps-panel-title">物料有效性分布（{{ effectivenessTotal }} 个有量物料）</h3>
          <ChartBar
            :items="effectivenessBars"
            :max="effectivenessMax"
            :ticks="effectivenessTicks"
            :height="300"
            :view-width="640"
            :bar-width-ratio="0.52"
            aria-label="物料有效性分布柱状图"
          />
          <div class="mps-pill-legend">
            <span
              v-for="item in PLAN_GRADE_LEGEND"
              :key="item.grade"
              class="mps-grade-legend-pill"
              :style="{ background: item.bg, color: item.color }"
            >
              {{ item.grade }} {{ item.label }}
            </span>
          </div>
        </article>

        <article class="mps-card mps-chart-panel">
          <h3 class="mps-panel-title">偏差类型构成</h3>
          <HBarChart
            :items="deviationBars"
            :max="deviationMax"
            :ticks="deviationTicks"
            :view-width="640"
            :row-height="35"
            aria-label="偏差类型构成横向条形图"
          />
          <div class="mps-pill-legend mps-pill-legend-start">
            <span
              v-for="item in PLAN_DEVIATION_TYPES"
              :key="item.label"
              class="mps-dev-legend-pill"
            >
              <i class="mps-legend-dot" :style="{ background: item.color }"></i>
              <span>{{ item.label }}</span>
              <b>{{ item.value }}</b>
            </span>
          </div>
        </article>
      </div>
    </section>

    <!-- 三、单个项目看明细 -->
    <section v-if="activeSection === 'eff-project'" id="eff-project" class="mps-section mps-anchor-section">
      <SectionTitle title="三、单个项目看明细" />
      <div class="mps-card mps-plan-project-card">
        <div class="mps-project-selector">
          <label>
            <span>项目号</span>
            <span class="mps-select mps-project-select">
              <select v-model="selectedProjectCode">
                <option v-for="item in projects" :key="item.code" :value="item.code">
                  {{ item.code }}（{{ item.materialCount }} 个物料，有效性 {{ Math.round(item.validity) }}%）
                </option>
              </select>
            </span>
          </label>
        </div>

        <div class="mps-plan-project-kpis">
          <article class="mps-plan-kpi is-up">
            <div class="mps-plan-kpi-value is-up">{{ currentProject.validity.toFixed(1) }}%</div>
            <div class="mps-plan-kpi-label">物料加权有效性</div>
            <div class="mps-plan-kpi-hint">
              {{ currentProject.code }}：{{ currentProject.materialCount }} 个物料逐个对比后按量加权（主指标）
            </div>
          </article>
          <article class="mps-plan-kpi is-down">
            <div class="mps-plan-kpi-value is-down">{{ currentProject.qtyDiff }}</div>
            <div class="mps-plan-kpi-label">量差</div>
            <div class="mps-plan-kpi-hint">
              主 {{ fmtInt(currentProject.mainTotal) }} → 加工 {{ fmtInt(currentProject.procTotal) }}
            </div>
          </article>
          <article class="mps-plan-kpi is-up">
            <div class="mps-plan-kpi-value is-up">{{ currentProject.rhythmShift }}</div>
            <div class="mps-plan-kpi-label">节奏偏移度</div>
            <div class="mps-plan-kpi-hint">周占比分布差异</div>
          </article>
          <article class="mps-plan-kpi is-warn">
            <div class="mps-plan-kpi-value is-warn">{{ currentProject.deviationType }}</div>
            <div class="mps-plan-kpi-label">偏差类型</div>
            <div class="mps-plan-kpi-hint">{{ deviationHint }}</div>
          </article>
        </div>

        <div class="mps-plan-two-col">
          <article class="mps-card mps-chart-panel mps-sub-card">
            <h3 class="mps-panel-title">{{ currentProject.code }} 分周计划摆放</h3>
            <ComboBarLine
              :labels="PLAN_WEEK_LABELS"
              :sub-labels="PLAN_WEEK_SUBS"
              :bars="projectBars"
              :lines="projectLines"
              :left-axis="projectLeftAxis"
              :right-axis="projectRightAxis"
              :bar-label-format="wanFormat"
              left-title="当期计划量"
              right-title="累计量（有效对比区间）"
              :height="320"
              :view-width="620"
              :aria-label="`${currentProject.code} 分周计划摆放组合图`"
            />
          </article>
          <article class="mps-card mps-chart-panel mps-sub-card">
            <h3 class="mps-panel-title">节奏形状对比</h3>
            <ComboBarLine
              :labels="PLAN_WEEK_LABELS"
              :sub-labels="PLAN_WEEK_SUBS"
              :bars="shapeBars"
              :lines="[]"
              :left-axis="{ min: 0, max: 100, step: 10, format: (v: number) => `${v}%` }"
              :bar-label-format="(v: number) => `${v}%`"
              :height="300"
              :view-width="620"
              aria-label="节奏形状对比柱状图"
            />
          </article>
        </div>
      </div>

      <h3 class="mps-table-title">
        子型号明细（{{ projectMaterialRows.length }} 个物料，按计划量排序）
      </h3>
      <div class="mps-table-card mps-plan-table-card">
        <PlanMaterialTable :rows="projectMaterialRows" initial-sort="planQty_desc" />
      </div>
    </section>

    <!-- 四、物料明细 -->
    <section v-if="activeSection === 'eff-materials'" id="eff-materials" class="mps-section mps-anchor-section">
      <SectionTitle title="四、物料明细" />

      <div class="mps-table-card mps-detail-card">
        <MpsFilterBar aria-label="物料明细筛选">
          <MpsFilterSelect v-model="filterCode" label="编码" :options="codeFilterOptions" />
          <MpsFilterSelect v-model="filterDescription" label="描述" :options="descriptionFilterOptions" />
          <MpsFilterSelect v-model="filterProject" label="项目" :options="projectFilterOptions" />
          <MpsFilterSelect v-model="filterPlanner" label="计划员" :options="plannerFilterOptions" />
          <MpsFilterSelect v-model="filterFactory" label="工厂" :options="factoryFilterOptions" />
          <MpsFilterSelect v-model="filterDeviation" label="类型" :options="deviationFilterOptions" />
          <MpsFilterSelect v-model="filterGrade" label="档位" :options="gradeFilterOptions" />
          <MpsFilterCheckbox v-model="onlyVolume" label="范围" text="只看有量物料" />
          <template #actions>
            <button type="button" class="mps-btn-primary" @click="applyPlanSearch">搜索</button>
            <button type="button" class="mps-btn-reset" @click="resetPlanFilters">重置</button>
            <button type="button" class="mps-btn-outline-sm" @click="exportMaterialsCsv">导出 CSV</button>
          </template>
        </MpsFilterBar>

        <PlanMaterialTable :rows="filteredMaterials" initial-sort="validity_asc" />
      </div>
    </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import ChartBar, { type BarChartItem } from './ChartBar.vue'
import ComboBarLine, { type ComboBarSeries, type ComboLineSeries } from './ComboBarLine.vue'
import HBarChart, { type HBarItem } from './HBarChart.vue'
import PlanMaterialTable from './PlanMaterialTable.vue'
import MpsAnchorNav from './MpsAnchorNav.vue'
import MpsFilterBar from './MpsFilterBar.vue'
import MpsFilterCheckbox from './MpsFilterCheckbox.vue'
import MpsFilterSelect from './MpsFilterSelect.vue'
import SectionTitle from './SectionTitle.vue'
import { fmtInt, parseNumber } from '../calc'
import { showMpsToast } from '../toast'
import { ENTITY_OPTIONS } from '../constants'
import { fetchPlanEffectiveness, fetchValidityData } from '../mpsApi'
import { buildValidityEffectiveness } from '../validityEffectivenessAdapter'
import { buildValidityMaterialRows } from '../validityMaterialAdapter'
import { toKpiItem, type MpsEffectivenessMaterialApi, type MpsEffectivenessResponse } from '../apiTypes'
import type { KpiItem, MpsEntity, PlanMaterialRow } from '../types'

const props = defineProps<{ entity: MpsEntity; period: string; refreshKey?: number }>()
const emit = defineEmits<{
  (event: 'loading', value: boolean): void
  (event: 'loaded', value: string): void
}>()

const response = ref<MpsEffectivenessResponse | null>(null)
const loading = ref(false)
const error = ref('')

const activeSection = ref('eff-weekly')

const planAnchors = [
  { id: 'eff-weekly', label: '分周计划摆放' },
  { id: 'eff-dist', label: '有效性与问题类型' },
  { id: 'eff-project', label: '单个项目明细' },
  { id: 'eff-materials', label: '物料明细' },
]

const kpiCards = computed<KpiItem[]>(() => (response.value?.kpi ?? []).map(toKpiItem))

function kpiToneClass(item: KpiItem) {
  if (item.tone === 'down') return 'is-down'
  if (item.tone === 'primary') return 'is-warn'
  return 'is-up'
}

const entityLabel = computed(() => ENTITY_OPTIONS.find((option) => option.value === props.entity)?.label ?? props.entity)

const PLAN_WEEK_LABELS = computed<string[]>(() => response.value?.weeklyCompare?.weekLabels ?? [])
const PLAN_WEEK_SUBS = computed<string[]>(() => response.value?.weeklyCompare?.weekSubs ?? [])

const planBars = computed<ComboBarSeries[]>(() => [
  { name: '主生产计划', color: '#1f5fd0', values: response.value?.weeklyCompare?.mainBars ?? [] },
  { name: '加工计划', color: '#e6a23f', values: response.value?.weeklyCompare?.procBars ?? [] },
])

const planLines = computed<ComboLineSeries[]>(() => [
  { name: '主计划累计', color: '#1f4e9e', values: response.value?.weeklyCompare?.mainCum ?? [], marker: 'circle' },
  { name: '加工计划累计', color: '#e6a23f', values: response.value?.weeklyCompare?.procCum ?? [], dashed: true, marker: 'diamond' },
])

function niceAxisMax(maxValue: number, steps: number) {
  const raw = Math.max(1, maxValue) * 1.12
  const step = raw / steps
  const magnitude = Math.pow(10, Math.floor(Math.log10(step)))
  const normalized = step / magnitude
  const nice = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10
  return nice * magnitude * steps
}

const planLeftAxis = computed(() => {
  const main = response.value?.weeklyCompare?.mainBars ?? []
  const proc = response.value?.weeklyCompare?.procBars ?? []
  const max = niceAxisMax(Math.max(0, ...main, ...proc), 5)
  const step = max / 5
  const digits = step < 10000 ? 1 : 0
  return {
    min: 0,
    max,
    step,
    format: (value: number) => (value === 0 ? '0' : `${(value / 10000).toFixed(digits)}万`),
  }
})

const planRightAxis = computed(() => {
  const mainCum = response.value?.weeklyCompare?.mainCum ?? []
  const procCum = response.value?.weeklyCompare?.procCum ?? []
  const max = niceAxisMax(Math.max(0, ...mainCum, ...procCum), 5)
  const step = max / 5
  return {
    min: 0,
    max,
    step,
    format: (value: number) => (value === 0 ? '0' : `${(value / 10000).toFixed(0)}万`),
  }
})

function wanFormat(value: number) {
  return `${(value / 10000).toFixed(1)}万`
}

const PLAN_GRADE_LEGEND = [
  { grade: 'A', label: '优秀 90%-100%', bg: '#e8f6ee', color: '#1e7a4c' },
  { grade: 'B', label: '良好 70%-90%', bg: '#e8f0fe', color: '#2563eb' },
  { grade: 'C', label: '一般 50%-70%', bg: '#fff4e0', color: '#b7791f' },
  { grade: 'D', label: '较差 30%-50%', bg: '#fdeee3', color: '#c2410c' },
  { grade: 'E', label: '失效 -1%-30%', bg: '#fdecea', color: '#c0392b' },
]

const EFFECT_COLORS = ['#d9342b', '#e04a36', '#e05a3d', '#e67e22', '#e88a2e', '#ed9b2e', '#e8a93a', '#2f6fed', '#3b82f6', '#1e9e5a']
const DEVIATION_COLORS = ['#1e9e5a', '#e6a23f', '#d9453f', '#2f6fed', '#8b5cf6', '#b91c1c', '#9aa5b1']

const effectivenessBars = computed<BarChartItem[]>(() =>
  (response.value?.effectivenessDistribution ?? []).map((bucket, index) => ({
    label: bucket.label,
    value: bucket.count,
    labelText: String(bucket.count),
    color: bucket.color || EFFECT_COLORS[index % EFFECT_COLORS.length],
  })),
)
const effectivenessTotal = computed(() => effectivenessBars.value.reduce((sum, bucket) => sum + bucket.value, 0))
const effectivenessAxis = computed(() => {
  const max = Math.max(1, ...effectivenessBars.value.map((item) => item.value))
  const rawStep = (max * 1.1) / 7
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)))
  const normalized = rawStep / magnitude
  const nice = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10
  const step = nice * magnitude
  const axisMax = Math.ceil((max * 1.1) / step) * step
  const ticks: number[] = []
  for (let value = 0; value <= axisMax; value += step) ticks.push(value)
  return { ticks, step, max: axisMax }
})
const effectivenessTicks = computed(() => effectivenessAxis.value.ticks)
const effectivenessMax = computed(() => effectivenessAxis.value.max)

const PLAN_DEVIATION_TYPES = computed(() =>
  (response.value?.deviationTypes ?? []).map((item, index) => ({
    label: item.label,
    value: item.value,
    color: item.color || DEVIATION_COLORS[index % DEVIATION_COLORS.length],
  })),
)
const deviationBars = computed<HBarItem[]>(() =>
  PLAN_DEVIATION_TYPES.value.map((item) => ({
    label: item.label,
    value: item.value,
    color: item.color,
  })),
)
const deviationAxis = computed(() => {
  const max = Math.max(1, ...deviationBars.value.map((item) => item.value))
  const rawStep = (max * 1.1) / 8
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)))
  const normalized = rawStep / magnitude
  const nice = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10
  const step = nice * magnitude
  const axisMax = Math.ceil((max * 1.1) / step) * step
  const ticks: number[] = []
  for (let value = 0; value <= axisMax; value += step) ticks.push(value)
  return { ticks, step, max: axisMax }
})
const deviationTicks = computed(() => deviationAxis.value.ticks)
const deviationMax = computed(() => deviationAxis.value.max)

function normalize4(values: number[] | null | undefined): [number, number, number, number] {
  const list = values ?? []
  return [parseNumber(list[0]), parseNumber(list[1]), parseNumber(list[2]), parseNumber(list[3])]
}

function fmtSignedPct(value: number) {
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(1)}%`
}

interface ProjectView {
  code: string
  materialCount: number
  validity: number
  qtyDiff: string
  qtyDiffAmount: number
  mainTotal: number
  procTotal: number
  rhythmShift: string
  deviationType: string
  mainBars: [number, number, number, number]
  procBars: [number, number, number, number]
}

const FALLBACK_PROJECT: ProjectView = {
  code: '-',
  materialCount: 0,
  validity: 0,
  qtyDiff: '—',
  qtyDiffAmount: 0,
  mainTotal: 0,
  procTotal: 0,
  rhythmShift: '0%',
  deviationType: '',
  mainBars: [0, 0, 0, 0],
  procBars: [0, 0, 0, 0],
}

const projects = computed<ProjectView[]>(() =>
  (response.value?.projects ?? []).map((row) => ({
    code: row.code,
    materialCount: row.materialCount,
    validity: parseNumber(row.validity),
    qtyDiff: fmtSignedPct(parseNumber(row.qtyDiff)),
    qtyDiffAmount: parseNumber(row.qtyDiffAmount),
    mainTotal: parseNumber(row.mainTotal),
    procTotal: parseNumber(row.procTotal),
    rhythmShift: `${parseNumber(row.rhythmShift)}%`,
    deviationType: row.deviationType,
    mainBars: normalize4(row.mainBars),
    procBars: normalize4(row.procBars),
  })),
)

/* Section 3 */
const selectedProjectCode = ref('')
watch(
  projects,
  (list) => {
    if (list.length && !list.some((item) => item.code === selectedProjectCode.value)) {
      selectedProjectCode.value = list[0].code
    }
  },
  { immediate: true },
)
const currentProject = computed(
  () => projects.value.find((item) => item.code === selectedProjectCode.value) ?? projects.value[0] ?? FALLBACK_PROJECT,
)

const deviationHint = computed(() => {
  switch (currentProject.value.deviationType) {
    case '节奏错位':
      return '四周总量对得上（±10% 内），但摆在了不同的周'
    case '加工超排':
      return '加工计划总量明显高于主计划，形成超排'
    case '加工欠排':
      return '加工计划总量明显低于主计划，形成欠排'
    default:
      return '两版计划存在偏差'
  }
})

const projectBars = computed<ComboBarSeries[]>(() => [
  { name: '主生产计划', color: '#1f5fd0', values: [...currentProject.value.mainBars] },
  { name: '加工计划', color: '#e6a23f', values: [...currentProject.value.procBars] },
])

function cumulative(values: [number, number, number, number]) {
  const result: number[] = []
  let sum = 0
  for (const value of values) {
    sum += value
    result.push(sum)
  }
  return result
}

const projectLines = computed<ComboLineSeries[]>(() => [
  { name: '主计划累计', color: '#1f4e9e', values: cumulative(currentProject.value.mainBars), marker: 'circle' },
  {
    name: '加工计划累计',
    color: '#e6a23f',
    values: cumulative(currentProject.value.procBars),
    dashed: true,
    marker: 'diamond',
  },
])

const projectLeftAxis = computed(() => {
  const max = niceAxisMax(Math.max(...currentProject.value.mainBars, ...currentProject.value.procBars), 5)
  const step = max / 5
  const digits = step < 10000 ? 1 : 0
  return {
    min: 0,
    max,
    step,
    format: (value: number) => (value === 0 ? '0' : `${(value / 10000).toFixed(digits)}万`),
  }
})

const projectRightAxis = computed(() => {
  const maxMain = cumulative(currentProject.value.mainBars)[3]
  const maxProc = cumulative(currentProject.value.procBars)[3]
  const max = niceAxisMax(Math.max(maxMain, maxProc), 5)
  const step = max / 5
  return {
    min: 0,
    max,
    step,
    format: (value: number) => (value === 0 ? '0' : `${(value / 10000).toFixed(0)}万`),
  }
})

const shapeBars = computed<ComboBarSeries[]>(() => {
  const mainSum = currentProject.value.mainBars.reduce((sum, value) => sum + value, 0) || 1
  const procSum = currentProject.value.procBars.reduce((sum, value) => sum + value, 0) || 1
  return [
    {
      name: '主生产计划占比',
      color: '#1f5fd0',
      values: currentProject.value.mainBars.map((value) => Math.round((value / mainSum) * 100)),
    },
    {
      name: '加工计划占比',
      color: '#e6a23f',
      values: currentProject.value.procBars.map((value) => Math.round((value / procSum) * 100)),
    },
  ]
})

function toPlanMaterialRow(row: MpsEffectivenessMaterialApi): PlanMaterialRow {
  return {
    id: row.id,
    code: row.code,
    desc: row.desc,
    project: row.project,
    planner: row.planner,
    planQty: parseNumber(row.planQty),
    grade: row.grade as PlanMaterialRow['grade'],
    validity: parseNumber(row.validity),
    main: normalize4(row.main),
    proc: normalize4(row.proc),
    cumulative: normalize4(row.cumulative),
    qtyDiff: fmtSignedPct(parseNumber(row.qtyDiff)),
    deviation: row.deviation,
    deviationColor: (row.deviationColor as PlanMaterialRow['deviationColor']) ?? 'gray',
    wip: parseNumber(row.wip),
    adjust: parseNumber(row.adjust),
    factory: row.factory,
    hasVolume: Boolean(row.hasVolume),
  }
}

const materialRows = computed<PlanMaterialRow[]>(() =>
  (response.value?.materialRows ?? []).map(toPlanMaterialRow),
)
const validityMaterialRows = ref<PlanMaterialRow[]>([])

const projectMaterialRows = computed<PlanMaterialRow[]>(() => {
  const code = currentProject.value.code
  const fromMap = response.value?.projectMaterials?.[code]
  if (fromMap && fromMap.length) return fromMap.map(toPlanMaterialRow)
  return materialRows.value.filter((row) => row.project === code)
})

/* Section 4 filters */
const filterCode = ref('all')
const filterDescription = ref('all')
const filterProject = ref('all')
const filterPlanner = ref('all')
const filterFactory = ref('all')
const filterDeviation = ref('all')
const filterGrade = ref('all')
const onlyVolume = ref(true)
const appliedPlan = reactive({
  code: 'all',
  description: 'all',
  project: 'all',
  planner: 'all',
  factory: 'all',
  deviation: 'all',
  grade: 'all',
  onlyVolume: true,
})

function applyPlanSearch() {
  appliedPlan.code = filterCode.value
  appliedPlan.description = filterDescription.value
  appliedPlan.project = filterProject.value
  appliedPlan.planner = filterPlanner.value
  appliedPlan.factory = filterFactory.value
  appliedPlan.deviation = filterDeviation.value
  appliedPlan.grade = filterGrade.value
  appliedPlan.onlyVolume = onlyVolume.value
}

function unique(values: string[]) {
  return Array.from(new Set(values)).sort((a, b) => a.localeCompare(b, 'zh-CN'))
}

const projectOptions = computed(() => unique(validityMaterialRows.value.map((row) => row.project)))
const plannerOptions = computed(() => unique(validityMaterialRows.value.map((row) => row.planner)))
const factoryOptions = computed(() => unique(validityMaterialRows.value.map((row) => row.factory)))
const deviationOptions = computed(() =>
  unique(validityMaterialRows.value.map((row) => row.deviation).filter(Boolean)),
)
const gradeOptions = ['A', 'B', 'C', 'D', 'E']

function withAll(allLabel: string, list: string[]) {
  return [{ label: allLabel, value: 'all' }, ...list.map((item) => ({ label: item, value: item }))]
}

const codeOptions = computed(() => unique(validityMaterialRows.value.map((row) => row.code)))
const descriptionOptions = computed(() => unique(validityMaterialRows.value.map((row) => row.desc)))
const projectFilterOptions = computed(() => withAll('全部项目', projectOptions.value))
const plannerFilterOptions = computed(() => withAll('全部计划员', plannerOptions.value))
const factoryFilterOptions = computed(() => withAll('全部工厂', factoryOptions.value))
const codeFilterOptions = computed(() => withAll('全部编码', codeOptions.value))
const descriptionFilterOptions = computed(() => withAll('全部描述', descriptionOptions.value))
const deviationFilterOptions = computed(() => [
  { label: '全部类型', value: 'all' },
  ...deviationOptions.value.map((item) => ({ label: item, value: item })),
])
const gradeFilterOptions = withAll('全部档位', gradeOptions)

const filteredMaterials = computed(() => {
  return validityMaterialRows.value.filter((row) => {
    if (appliedPlan.code !== 'all' && row.code !== appliedPlan.code) return false
    if (appliedPlan.description !== 'all' && row.desc !== appliedPlan.description) return false
    if (appliedPlan.project !== 'all' && row.project !== appliedPlan.project) return false
    if (appliedPlan.planner !== 'all' && row.planner !== appliedPlan.planner) return false
    if (appliedPlan.factory !== 'all' && row.factory !== appliedPlan.factory) return false
    if (appliedPlan.deviation !== 'all' && row.deviation !== appliedPlan.deviation) return false
    if (appliedPlan.grade !== 'all' && row.grade !== appliedPlan.grade) return false
    if (appliedPlan.onlyVolume && !row.hasVolume) return false
    return true
  })
})

function resetPlanFilters() {
  filterCode.value = 'all'
  filterDescription.value = 'all'
  filterProject.value = 'all'
  filterPlanner.value = 'all'
  filterFactory.value = 'all'
  filterDeviation.value = 'all'
  filterGrade.value = 'all'
  onlyVolume.value = true
  applyPlanSearch()
}

function exportMaterialsCsv() {
  if (!filteredMaterials.value.length) {
    showMpsToast('没有可导出的物料')
    return
  }
  const header = [
    '物料',
    '物料描述',
    '项目号',
    '计划员',
    '计划量',
    '有效性',
    '档位',
    'WK1主',
    'WK1加工',
    'WK2主',
    'WK2加工',
    'WK3主',
    'WK3加工',
    'WK4主',
    'WK4加工',
    '累计有效性',
    '量差',
    '偏差类型',
    '在制工单',
    '加工调整',
    '工厂',
  ]
  const lines = filteredMaterials.value.map((row: PlanMaterialRow) =>
    [
      row.code,
      row.desc,
      row.project,
      row.planner,
      row.planQty,
      `${row.validity}%`,
      row.grade,
      row.main[0],
      row.proc[0],
      row.main[1],
      row.proc[1],
      row.main[2],
      row.proc[2],
      row.main[3],
      row.proc[3],
      row.cumulative.map((item) => `${item}%`).join(' > '),
      row.qtyDiff,
      row.deviation,
      row.wip,
      row.adjust,
      row.factory,
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(','),
  )
  const blob = new Blob([`﻿${[header.join(','), ...lines].join('\n')}`], {
    type: 'text/csv;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = '物料有效性明细.csv'
  link.click()
  URL.revokeObjectURL(url)
  showMpsToast(`已导出 ${filteredMaterials.value.length} 条物料明细`)
}

async function load() {
  if (!props.period) return
  loading.value = true
  emit('loading', true)
  error.value = ''
  try {
    const [data, validityRows] = await Promise.all([
      fetchPlanEffectiveness(props.entity, props.period),
      fetchValidityData(props.entity, props.period).catch(() => []),
    ])
    const parsedValidityRows = buildValidityMaterialRows(validityRows, props.entity)
    validityMaterialRows.value = parsedValidityRows
    const summary = buildValidityEffectiveness(parsedValidityRows, props.period)
    response.value = {
      ...data,
      kpi: summary.kpi,
      weeklyCompare: summary.weeklyCompare,
      effectivenessDistribution: summary.effectivenessDistribution,
      deviationTypes: summary.deviationTypes,
    }
    emit('loaded', data.updatedAt ?? '')
  } catch (ex) {
    const message = ex instanceof Error ? ex.message : '加载计划有效性数据失败'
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

watch(
  [() => props.entity, () => props.period, () => props.refreshKey],
  () => void load(),
  { immediate: true },
)
</script>
