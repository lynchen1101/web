<template>
  <div class="mps-module">
    <div v-if="loading && !response" class="mps-card mps-placeholder">正在加载多期趋势数据...</div>
    <div v-else-if="error && !response" class="mps-card mps-placeholder">
      <p>{{ error }}</p>
      <button type="button" class="mps-btn-primary" @click="load">重试</button>
    </div>
    <template v-else-if="response">
    <KpiCards :kpis="TREND_KPIS" />

    <MpsAnchorNav v-model="activeSection" :items="anchors" aria-label="多期趋势区块导航" />


    <!-- 一、波动率趋势 -->
    <section v-if="activeSection === 'trend-vol'" id="trend-vol" class="mps-section mps-anchor-section">
      <SectionTitle title="一、波动率趋势" />
      <div class="mps-card mps-chart-panel">
        <h3 class="mps-chart-title">加权波动率趋势（%，越低越好）</h3>
        <LineChart
          :labels="TREND_X_LABELS"
          :series="trendVolSeries"
          :left-axis="{ min: 0, max: 60, step: 10, format: (v: number) => String(v) }"
          legend="top"
          legend-style="box"
          :height="300"
          aria-label="加权波动率趋势折线图"
        />
      </div>

      <div class="mps-table-card mps-table-gap">
        <div class="mps-table-scroll">
          <table class="mps-table mps-data-table mps-trend-detail-table">
            <thead>
              <tr>
                <th>期次(WK1起)</th>
                <th>物料数</th>
                <th>三周总量</th>
                <th>波动率(全量)</th>
                <th>环比</th>
                <th>波动率(CP)</th>
                <th>环比</th>
                <th>&lt;10%占比</th>
                <th>≥90%条数</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in trendPaged" :key="row.period">
                <td>{{ row.period }}</td>
                <td>{{ fmtInt(row.materials) }}</td>
                <td>{{ fmtInt(row.total3w) }}</td>
                <td>{{ row.allVol }}</td>
                <td>{{ row.allDiff }}</td>
                <td>{{ row.cpVol }}</td>
                <td>{{ row.cpDiff }}</td>
                <td>{{ row.under10 }}</td>
                <td>{{ row.ge90 }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      <div class="mps-table-footer">
        <span>共 {{ trendTotal }} 条</span>
        <MpsPagination
          :page="trendPage"
          :page-size="trendPageSize"
          :total="trendTotal"
          @update:page="trendPage = $event"
          @update:page-size="trendPageSize = $event"
        />
      </div>
      </div>
    </section>

    <!-- 二、各期 W1~W4 计划量分布 -->
    <section v-if="activeSection === 'trend-dist'" id="trend-dist" class="mps-section mps-anchor-section">
      <SectionTitle title="二、各期 W1~W4 计划量分布" />
      <div class="mps-card mps-dist-panel">
        <h3 class="mps-panel-title">各期 W1~W4 计划量（同一时间轴，自上而下为各期次）</h3>
        <div class="mps-stair-wrap">
          <svg
            class="mps-chart-svg"
            :viewBox="`0 0 ${STAIR.width} ${STAIR.height}`"
            role="img"
            aria-label="各期 W1~W4 计划量分布阶梯图"
          >
            <!-- vertical grid -->
            <line
              v-for="(label, index) in DISTRIBUTION_X"
              :key="`grid-${label}`"
              :x1="stairColCenter(index)"
              :y1="STAIR.top"
              :x2="stairColCenter(index)"
              :y2="STAIR.top + DISTRIBUTION_PERIODS.length * STAIR.rowH"
              stroke="#eef1f6"
              stroke-width="1"
            />
            <!-- rows -->
            <g v-for="(period, rowIndex) in DISTRIBUTION_PERIODS" :key="period.code">
              <line
                :x1="STAIR.padLeft"
                :y1="stairBaseline(rowIndex)"
                :x2="STAIR.width - STAIR.padRight"
                :y2="stairBaseline(rowIndex)"
                stroke="#dfe4ee"
                stroke-width="1"
              />
              <text
                :x="STAIR.padLeft - 8"
                :y="stairBaseline(rowIndex) - 14"
                text-anchor="end"
                class="mps-stair-label"
              >
                {{ period.code }} 期
              </text>
              <template v-for="(share, weekIndex) in period.shares" :key="`${period.code}-${weekIndex}`">
                <rect
                  :x="stairBarX(rowIndex, weekIndex)"
                  :y="stairBaseline(rowIndex) - stairBarHeight(share)"
                  :width="STAIR.barWidth"
                  :height="stairBarHeight(share)"
                  :fill="period.color"
                >
                  <title>{{ period.code }} 期 W{{ weekIndex + 1 }}：{{ share.toFixed(1) }}%</title>
                </rect>
                <text
                  :x="stairBarX(rowIndex, weekIndex) + STAIR.barWidth / 2"
                  :y="stairBaseline(rowIndex) - stairBarHeight(share) - 4"
                  text-anchor="middle"
                  class="mps-stair-value"
                  :fill="period.color"
                >
                  {{ share.toFixed(1) }}%
                </text>
              </template>
            </g>
            <!-- x labels -->
            <text
              v-for="(label, index) in DISTRIBUTION_X"
              :key="`x-${label}`"
              :x="stairColCenter(index)"
              :y="STAIR.top + DISTRIBUTION_PERIODS.length * STAIR.rowH + 16"
              :transform="`rotate(-45 ${stairColCenter(index)} ${STAIR.top + DISTRIBUTION_PERIODS.length * STAIR.rowH + 16})`"
              text-anchor="end"
              class="mps-stair-x"
            >
              {{ label }}
            </text>
          </svg>
        </div>
      </div>
    </section>

    <!-- 三、均衡性趋势 -->
    <section v-if="activeSection === 'trend-balance'" id="trend-balance" class="mps-section mps-anchor-section">
      <SectionTitle title="三、均衡性趋势" />
      <div class="mps-card mps-chart-panel">
        <h3 class="mps-chart-title">前四周均衡率趋势（%，越高越好）</h3>
        <LineChart
          :labels="TREND_X_LABELS"
          :series="balanceSeries"
          :left-axis="{ min: 60, max: 100, step: 10, format: (v: number) => String(v) }"
          legend="top"
          legend-style="box"
          :height="300"
          aria-label="前四周均衡率趋势折线图"
        />
      </div>

      <div class="mps-table-card mps-table-gap">
        <div class="mps-table-scroll">
          <table class="mps-table mps-data-table mps-balance-trend-table">
            <thead>
              <tr>
                <th>期次(W1起)</th>
                <th>W1~W4 区间</th>
                <th>四周总量(全量)</th>
                <th>均衡率(全量)</th>
                <th>均衡率(CP)</th>
                <th>CP峰谷比</th>
                <th>CP量加权</th>
                <th>CP达标</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in balancePaged" :key="row.period">
                <td>{{ row.period }}</td>
                <td>{{ row.range }}</td>
                <td>{{ fmtInt(row.total4w) }}</td>
                <td>{{ row.allBalance }}</td>
                <td>{{ row.cpBalance }}</td>
                <td>{{ row.peakRatio }}</td>
                <td>{{ row.cpWeighted }}</td>
                <td>{{ row.cpQualified }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      <div class="mps-table-footer">
        <span>共 {{ balanceTotal }} 条</span>
        <MpsPagination
          :page="balancePage"
          :page-size="balancePageSize"
          :total="balanceTotal"
          @update:page="balancePage = $event"
          @update:page-size="balancePageSize = $event"
        />
      </div>
      </div>
    </section>

    <!-- 四、两个指标合看（CP 整机） -->
    <section v-if="activeSection === 'trend-dual'" id="trend-dual" class="mps-section mps-anchor-section">
      <SectionTitle title="四、两个指标合看（CP 整机）" />
      <div class="mps-card mps-chart-panel">
        <h3 class="mps-chart-title">CP 整机：波动率 vs 均衡率</h3>
        <LineChart
          :labels="TREND_X_LABELS"
          :series="dualSeries"
          :left-axis="{ min: 0, max: 45, step: 10, format: (v: number) => String(v) }"
          :right-axis="{ min: 60, max: 100, step: 10, format: (v: number) => String(v) }"
          legend="top"
          legend-style="box"
          left-title="波动率(%)"
          right-title="均衡率(%)"
          :height="310"
          aria-label="CP 整机波动率与均衡率双轴折线图"
        />
      </div>
    </section>

    <!-- 五、各产品线波动率趋势 -->
    <section v-if="activeSection === 'trend-lines'" id="trend-lines" class="mps-section mps-anchor-section">
      <SectionTitle title="五、各产品线波动率趋势" />
      <div class="mps-card mps-chart-panel">
        <h3 class="mps-chart-title">各产品线加权波动率（%）</h3>
        <LineChart
          :labels="TREND_X_LABELS"
          :series="productLineSeries"
          :left-axis="{ min: 0, max: 90, step: 10, format: (v: number) => String(v) }"
          legend="top"
          legend-style="box"
          :height="320"
          aria-label="各产品线加权波动率趋势折线图"
        />
      </div>
    </section>

    <!-- 六、首月加量趋势（负向影响） -->
    <section v-if="activeSection === 'trend-first-month'" id="trend-first-month" class="mps-section mps-anchor-section">
      <SectionTitle title="六、首月加量趋势（负向影响）" />
      <div class="mps-card mps-chart-panel">
        <h3 class="mps-chart-title">各期首月加量（件，仅统计调大部分）</h3>
        <ChartBar
          :items="firstMonthBars"
          :max="firstMonthMax"
          :ticks="firstMonthTicks"
          :format-tick="fmtInt"
          :height="300"
          :view-width="1000"
          :bar-width-ratio="0.48"
          aria-label="各期首月加量柱状图"
        />
      </div>

      <h3 class="mps-table-title">各期首月加量明细</h3>
      <div class="mps-table-card">
        <div class="mps-table-scroll">
          <table class="mps-table mps-data-table mps-firstmonth-table">
            <colgroup>
              <col style="width: 170px" />
              <col style="width: 170px" />
              <col style="width: 120px" />
              <col style="width: 170px" />
              <col style="width: 220px" />
              <col style="width: 170px" />
            </colgroup>
            <thead>
              <tr>
                <th>期次(WK1起)</th>
                <th>首月加量</th>
                <th>条数</th>
                <th>占首月总量</th>
                <th>冲击度最高</th>
                <th>单条最大加量</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in firstMonthPaged" :key="row.period">
                <td>{{ row.period }}</td>
                <td class="text-up mps-bold">{{ fmtSignedInt(row.added) }}</td>
                <td>{{ row.count }}</td>
                <td>{{ row.share }}</td>
                <td>{{ row.topPlanner }}</td>
                <td>{{ fmtSignedInt(row.maxSingle) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      <div class="mps-table-footer">
        <span>共 {{ firstMonthTotal }} 条</span>
        <MpsPagination
          :page="firstMonthPage"
          :page-size="firstMonthPageSize"
          :total="firstMonthTotal"
          @update:page="firstMonthPage = $event"
          @update:page-size="firstMonthPageSize = $event"
        />
      </div>
      </div>

      <h3 class="mps-table-title">主计划员首月加量排行（选定范围累计）</h3>
      <div class="mps-table-card">
        <div class="mps-table-scroll">
          <table class="mps-table mps-matrix-table">
            <thead>
              <tr>
                <th class="mps-sticky-col">主计划员</th>
                <th v-for="label in TREND_X_LABELS" :key="label">{{ label }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in plannerPaged" :key="row.planner">
                <td class="mps-sticky-col mps-matrix-name">{{ row.planner }}</td>
                <td v-for="(value, index) in row.values" :key="index">
                  {{ value == null ? '—' : fmtInt(value) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      <div class="mps-table-footer">
        <span>共 {{ plannerTotal }} 条</span>
        <MpsPagination
          :page="plannerPage"
          :page-size="plannerPageSize"
          :total="plannerTotal"
          @update:page="plannerPage = $event"
          @update:page-size="plannerPageSize = $event"
        />
      </div>
      </div>
    </section>

    <!-- 七、高贡献项目多期表现 -->
    <section v-if="activeSection === 'trend-projects'" id="trend-projects" class="mps-section mps-anchor-section">
      <SectionTitle title="七、高贡献项目多期表现" />
      <div class="mps-card mps-matrix-card">
        <div class="mps-table-scroll">
          <table class="mps-table mps-matrix-table">
            <thead>
              <tr>
                <th class="mps-sticky-col">项目号</th>
                <th v-for="label in TREND_X_LABELS" :key="label">{{ label }}</th>
                <th>累计</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in projectPaged" :key="row.project">
                <td class="mps-sticky-col mps-matrix-name">{{ row.project }}</td>
                <td v-for="(value, index) in row.values" :key="index">
                  {{ value == null ? '—' : value.toFixed(2) }}
                </td>
                <td class="mps-bold">{{ row.total.toFixed(2) }}</td>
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
import KpiCards from './KpiCards.vue'
import MpsAnchorNav from './MpsAnchorNav.vue'
import MpsPagination from './MpsPagination.vue'
import LineChart, { type LineSeries } from './LineChart.vue'
import SectionTitle from './SectionTitle.vue'
import { fmtInt, fmtSignedInt, parseNullableNumber, parseNumber } from '../calc'
import { usePagination } from '../usePagination'
import { fetchMultiPeriodTrend } from '../mpsApi'
import { showMpsToast } from '../toast'
import { toKpiItem, type MpsTrendResponse } from '../apiTypes'
import type { KpiItem, MpsEntity } from '../types'

const props = defineProps<{ entity: MpsEntity; start: string; end: string; refreshKey?: number }>()
const emit = defineEmits<{
  (event: 'loading', value: boolean): void
  (event: 'loaded', value: string): void
}>()

const response = ref<MpsTrendResponse | null>(null)
const loading = ref(false)
const error = ref('')

const TREND_KPIS = computed<KpiItem[]>(() => (response.value?.kpi ?? []).map(toKpiItem))
const TREND_X_LABELS = computed<string[]>(() => response.value?.periodLabels ?? [])
const ALL_VOLATILITY = computed<number[]>(() => response.value?.volatilityTrend?.all ?? [])
const CP_VOLATILITY = computed<number[]>(() => response.value?.volatilityTrend?.cp ?? [])
const ALL_BALANCE = computed<number[]>(() => response.value?.balanceTrend?.all ?? [])
const CP_BALANCE = computed<number[]>(() => response.value?.balanceTrend?.cp ?? [])

function fmtSignedDiff(value: number | null): string {
  const number = parseNullableNumber(value)
  if (number == null) return '—'
  return `${number > 0 ? '+' : ''}${number.toFixed(1)}`
}

const TREND_DETAIL_ROWS = computed(() =>
  (response.value?.volatilityDetail ?? []).map((row) => ({
    period: row.period,
    materials: row.materials,
    total3w: row.total3w,
    allVol: `${parseNumber(row.allVol).toFixed(2)}%`,
    allDiff: fmtSignedDiff(row.allDiff),
    cpVol: `${parseNumber(row.cpVol).toFixed(2)}%`,
    cpDiff: fmtSignedDiff(row.cpDiff),
    under10: `${parseNumber(row.under10).toFixed(1)}%`,
    ge90: row.ge90,
  })),
)

const DISTRIBUTION_PERIODS = computed(() =>
  (response.value?.distributionPeriods ?? []).map((period) => ({
    code: period.code,
    shares: [
      parseNumber(period.shares?.[0]),
      parseNumber(period.shares?.[1]),
      parseNumber(period.shares?.[2]),
      parseNumber(period.shares?.[3]),
    ] as [number, number, number, number],
    color: period.color,
  })),
)
const DISTRIBUTION_X = computed<string[]>(() => response.value?.distributionWeeks ?? [])

const BALANCE_TREND_ROWS = computed(() =>
  (response.value?.balanceDetail ?? []).map((row) => ({
    period: row.period,
    range: row.range,
    total4w: row.total4w,
    allBalance: `${parseNumber(row.allBalance).toFixed(1)}%`,
    cpBalance: `${parseNumber(row.cpBalance).toFixed(1)}%`,
    peakRatio: parseNullableNumber(row.peakRatio) == null ? '—' : parseNullableNumber(row.peakRatio)!.toFixed(2),
    cpWeighted: `${parseNumber(row.cpWeighted).toFixed(1)}%`,
    cpQualified: row.cpQualified,
  })),
)

const PRODUCT_LINE_VOLATILITY = computed(() => response.value?.productLineSeries ?? [])
const FIRST_MONTH_ROWS = computed(() =>
  (response.value?.firstMonthRows ?? []).map((row) => ({
    period: row.period,
    added: parseNumber(row.added),
    count: parseNumber(row.count),
    share: `${parseNumber(row.share).toFixed(1)}%`,
    topPlanner: row.topPlanner ?? '',
    maxSingle: parseNumber(row.maxSingle),
  })),
)
const PLANNER_FIRST_MONTH_MATRIX = computed(() =>
  (response.value?.plannerMatrix ?? []).map((row) => ({
    planner: row.planner,
    values: row.values.map((value) => parseNullableNumber(value)),
  })),
)
const PROJECT_CONTRIBUTION = computed(() =>
  (response.value?.projectContributions ?? []).map((row) => ({
    project: row.project,
    values: row.values.map((value) => parseNullableNumber(value)),
    total: parseNumber(row.total),
  })),
)

const trendVolSeries = computed<LineSeries[]>(() => [
  {
    name: '全量口径',
    color: '#1f4e9e',
    values: ALL_VOLATILITY.value,
    area: true,
    showLabels: true,
    labelColor: '#1f3f77',
    labelPosition: 'above',
    labelOffset: -6,
  },
  {
    name: 'CP 整机',
    color: '#d9534f',
    values: CP_VOLATILITY.value,
    showLabels: true,
    labelColor: '#c0392b',
    labelPosition: 'below',
    labelOffset: 13,
  },
])

const balanceSeries = computed<LineSeries[]>(() => [
  {
    name: '全量口径',
    color: '#2563eb',
    values: ALL_BALANCE.value,
    showLabels: true,
    labelColor: '#1d4ed8',
    labelPosition: 'above',
    labelOffset: -6,
  },
  {
    name: 'CP 整机',
    color: '#d99b2b',
    values: CP_BALANCE.value,
    showLabels: true,
    labelColor: '#b7791f',
    labelPosition: 'below',
    labelOffset: 13,
  },
])

const dualSeries = computed<LineSeries[]>(() => [
  {
    name: '波动率（越低越好）',
    color: '#d9534f',
    values: CP_VOLATILITY.value,
    showLabels: true,
    labelColor: '#c0392b',
    labelPosition: 'above',
    labelOffset: -6,
  },
  {
    name: '均衡率（越高越好）',
    color: '#1e8e4f',
    dashed: true,
    values: CP_BALANCE.value,
    axis: 'right',
    marker: 'circle',
    showLabels: true,
    labelColor: '#1e7a4c',
    labelPosition: 'above',
    labelOffset: -6,
  },
])

const productLineSeries = computed<LineSeries[]>(() =>
  PRODUCT_LINE_VOLATILITY.value.map((item) => ({
    name: item.name,
    color: item.color,
    values: item.values,
    dashed: item.dashed,
    showLastLabel: true,
    labelColor: item.color,
    labelPosition: 'above',
    labelOffset: -4,
  })),
)

const activeSection = ref('trend-vol')

const trendRows = computed(() => TREND_DETAIL_ROWS.value)
const {
  page: trendPage,
  pageSize: trendPageSize,
  total: trendTotal,
  paged: trendPaged,
} = usePagination(trendRows)

const balanceRows = computed(() => BALANCE_TREND_ROWS.value)
const {
  page: balancePage,
  pageSize: balancePageSize,
  total: balanceTotal,
  paged: balancePaged,
} = usePagination(balanceRows)

const firstMonthRows = computed(() => FIRST_MONTH_ROWS.value)
const {
  page: firstMonthPage,
  pageSize: firstMonthPageSize,
  total: firstMonthTotal,
  paged: firstMonthPaged,
} = usePagination(firstMonthRows)

const plannerRows = computed(() => PLANNER_FIRST_MONTH_MATRIX.value)
const {
  page: plannerPage,
  pageSize: plannerPageSize,
  total: plannerTotal,
  paged: plannerPaged,
} = usePagination(plannerRows)

const projectRows = computed(() => PROJECT_CONTRIBUTION.value)
const {
  page: projectPage,
  pageSize: projectPageSize,
  total: projectTotal,
  paged: projectPaged,
} = usePagination(projectRows)

const anchors = [
  { id: 'trend-vol', label: '波动率' },
  { id: 'trend-dist', label: 'W1~W4 分布' },
  { id: 'trend-balance', label: '均衡性' },
  { id: 'trend-dual', label: '指标合看' },
  { id: 'trend-lines', label: '产品线' },
  { id: 'trend-first-month', label: '首月加量' },
  { id: 'trend-projects', label: '高贡献项目' },
]

const firstMonthBars = computed<BarChartItem[]>(() =>
  FIRST_MONTH_ROWS.value.map((row, index) => ({
    label: TREND_X_LABELS.value[index] ?? row.period,
    value: row.added,
    color: '#dc4c46',
  })),
)

const firstMonthAxis = computed(() => {
  const max = Math.max(1, ...firstMonthBars.value.map((item) => item.value))
  const rawStep = (max * 1.1) / 9
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)))
  const normalized = rawStep / magnitude
  const nice = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10
  const step = nice * magnitude
  const axisMax = Math.ceil((max * 1.1) / step) * step
  const ticks: number[] = []
  for (let value = 0; value <= axisMax; value += step) ticks.push(value)
  return { max: axisMax, ticks }
})
const firstMonthMax = computed(() => firstMonthAxis.value.max)
const firstMonthTicks = computed(() => firstMonthAxis.value.ticks)

const STAIR = computed(() => ({
  width: 1000,
  height: 8 + DISTRIBUTION_PERIODS.value.length * 58 + 40,
  padLeft: 74,
  padRight: 14,
  top: 8,
  rowH: 58,
  barWidth: 17,
}))

function stairColCenter(index: number) {
  const stair = STAIR.value
  const innerW = stair.width - stair.padLeft - stair.padRight
  const colW = innerW / Math.max(1, DISTRIBUTION_X.value.length)
  return stair.padLeft + index * colW + colW / 2
}

function stairBaseline(rowIndex: number) {
  const stair = STAIR.value
  return stair.top + rowIndex * stair.rowH + stair.rowH - 10
}

function stairBarX(rowIndex: number, weekIndex: number) {
  const stair = STAIR.value
  const period = DISTRIBUTION_PERIODS.value[rowIndex]
  const startIndex = Math.max(0, DISTRIBUTION_X.value.indexOf(period?.code ?? ''))
  const innerW = stair.width - stair.padLeft - stair.padRight
  const colW = innerW / Math.max(1, DISTRIBUTION_X.value.length)
  const center = stair.padLeft + (startIndex + weekIndex) * colW + colW / 2
  return center - stair.barWidth / 2
}

const stairMaxShare = computed(() => {
  const values = DISTRIBUTION_PERIODS.value.flatMap((period) => period.shares)
  return Math.max(1, ...values.map((value) => parseNumber(value)))
})

function stairBarHeight(share: number) {
  const stair = STAIR.value
  const maxHeight = Math.max(8, stair.rowH - 20)
  return (Math.max(0, parseNumber(share)) / stairMaxShare.value) * maxHeight
}

async function load() {
  if (!props.start || !props.end) return
  loading.value = true
  emit('loading', true)
  error.value = ''
  try {
    const data = await fetchMultiPeriodTrend(props.entity, props.start, props.end)
    response.value = data
    emit('loaded', data.updatedAt ?? '')
  } catch (ex) {
    const message = ex instanceof Error ? ex.message : '加载多期趋势数据失败'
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
  [() => props.entity, () => props.start, () => props.end, () => props.refreshKey],
  () => void load(),
  { immediate: true },
)
</script>
