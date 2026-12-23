<template>
  <div class="mps-module">
    <div v-if="loading && !response" class="mps-card mps-placeholder">正在加载主计划调整比例数据...</div>
    <div v-else-if="error && !response" class="mps-card mps-placeholder">
      <p>{{ error }}</p>
      <button type="button" class="mps-btn-primary" @click="load">重试</button>
    </div>
    <template v-else-if="response">
    <KpiCards :kpis="ADJUST_KPIS" />


    <MpsAnchorNav v-model="activeSection" :items="adjustAnchors" aria-label="主计划调整比例区块导航" />

    <!-- 一、各期调整比例趋势 -->
    <section v-if="activeSection === 'adj-trend'" id="adj-trend" class="mps-section mps-anchor-section">
      <SectionTitle title="一、各期调整比例趋势" />
      <div class="mps-card mps-chart-panel">
        <LineChart
          :labels="ADJUST_PERIOD_LABELS"
          :series="adjustTrendSeries"
          :left-axis="{ min: 0, max: 100, step: 20, format: (v: number) => `${v}%` }"
          legend="bottom"
          legend-style="box"
          :height="320"
          aria-label="各期主计划调整比例趋势折线图"
        />
      </div>
    </section>

    <!-- 二、不一致数据点按自然周分布 -->
    <section v-if="activeSection === 'adj-inconsistent'" id="adj-inconsistent" class="mps-section mps-anchor-section">
      <SectionTitle title="二、不一致数据点按自然周分布" />
      <div class="mps-card mps-inconsistent-card">

        <div class="mps-chart-legend mps-gap-legend">
          <span class="mps-chart-legend-item">
            <i class="mps-legend-box" style="background: #d9342b; border-color: #d9342b"></i>
            <span>时间错位（周内挪期）</span>
          </span>
          <span class="mps-chart-legend-item">
            <i class="mps-legend-box" style="background: #8fc3f5; border-color: #8fc3f5"></i>
            <span>总量差异（周内不一致）</span>
          </span>
          <span class="mps-chart-legend-item">
            <i class="mps-legend-line" style="border-top-color: #d99b2b"></i>
            <span>不一致率</span>
          </span>
        </div>

        <div class="mps-chart-x-scroll mps-incon-scroll">
        <svg
          class="mps-chart-svg"
          :viewBox="`0 0 ${INCON.width} ${INCON.height}`"
          role="img"
          aria-label="不一致数据点按自然周分布组合图"
        >
          <text :x="INCON.pad.l" :y="16" class="mps-chart-axis-title">数据点数</text>
          <text :x="INCON.width - 8" y="16" text-anchor="end" class="mps-chart-axis-title">不一致率(%)</text>

          <g v-for="tick in inconTicksLeft" :key="`l-${tick}`">
            <line
              :x1="INCON.pad.l"
              :y1="inconYLeft(tick)"
              :x2="INCON.width - INCON.pad.r"
              :y2="inconYLeft(tick)"
              stroke="#e6e9f0"
              stroke-width="1"
            />
            <text :x="INCON.pad.l - 6" :y="inconYLeft(tick) + 3.5" text-anchor="end" class="mps-chart-tick">
              {{ fmtInt(tick) }}
            </text>
          </g>
          <text
            v-for="tick in inconTicksRight"
            :key="`r-${tick}`"
            :x="INCON.width - INCON.pad.r + 6"
            :y="inconYRight(tick) + 3.5"
            text-anchor="start"
            class="mps-chart-tick"
          >
            {{ inconTickLabel(tick) }}%
          </text>

          <template v-for="(label, index) in INCONSISTENT_LABELS" :key="label">
            <rect
              v-if="inconShift(index) > 0"
              :x="inconX(index) - INCON.barWidth / 2"
              :y="inconYLeft(inconShift(index))"
              :width="INCON.barWidth"
              :height="Math.max(0, inconYLeft(0) - inconYLeft(inconShift(index)))"
              fill="#d9342b"
            />
            <rect
              v-if="inconTotal(index) - inconShift(index) > 0"
              :x="inconX(index) - INCON.barWidth / 2"
              :y="inconYLeft(inconTotal(index))"
              :width="INCON.barWidth"
              :height="Math.max(0, inconYLeft(inconShift(index)) - inconYLeft(inconTotal(index)))"
              fill="#8fc3f5"
            />
            <text
              v-if="inconTotal(index) > 0"
              :x="inconX(index)"
              :y="inconYLeft(inconTotal(index)) - 5"
              text-anchor="middle"
              class="mps-incon-total-label"
            >
              {{ inconTotal(index) }}
            </text>
            <text
              :x="inconX(index)"
              :y="inconXLabelY"
              :transform="`rotate(-45 ${inconX(index)} ${inconXLabelY})`"
              text-anchor="end"
              class="mps-chart-x is-dense"
            >
              {{ label }}
            </text>
          </template>

          <path :d="inconLinePath" fill="none" stroke="#d99b2b" stroke-width="2" stroke-linejoin="round" />
          <template v-for="(rate, index) in INCONSISTENT_RATES" :key="`rate-${index}`">
            <circle :cx="inconX(index)" :cy="inconYRight(rate)" r="3.4" fill="#ffffff" stroke="#d99b2b" stroke-width="1.8" />
            <text
              :x="inconX(index)"
              :y="inconYRight(rate) - 8"
              text-anchor="middle"
              class="mps-incon-rate-label"
            >
              {{ rate.toFixed(1) }}%
            </text>
          </template>
        </svg>
        </div>
      </div>
    </section>

    <!-- 三、分项看谁调得多 -->
    <section v-if="activeSection === 'adj-ranking'" id="adj-ranking" class="mps-section mps-anchor-section">
      <SectionTitle title="三、分项看谁调得多" />
      <div class="mps-plan-two-col">
        <article class="mps-card mps-adjust-table-card">
          <h3 class="mps-panel-title">按产品线</h3>
          <div class="mps-table-scroll">
            <table class="mps-table mps-adjust-table mps-line-adjust-table">
              <thead>
                <tr>
                  <th class="align-left">产品线</th>
                  <th>总 SKU</th>
                  <th>有调整</th>
                  <th>调整比例</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in linePaged" :key="row.name">
                  <td class="align-left mps-bold">{{ row.name }}</td>
                  <td>{{ row.total }}</td>
                  <td>{{ row.adjusted }}</td>
                  <td>{{ row.ratio.toFixed(1) }}%</td>
                  <td class="mps-bar-cell">
                    <div class="mps-bar-track">
                      <div class="mps-bar-fill" :style="{ width: `${row.ratio}%` }"></div>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="mps-table-footer">
            <span>共 {{ lineTotal }} 条</span>
            <MpsPagination
              :page="linePage"
              :page-size="linePageSize"
              :total="lineTotal"
              @update:page="linePage = $event"
              @update:page-size="linePageSize = $event"
            />
          </div>
        </article>

        <article class="mps-card mps-adjust-table-card">
          <h3 class="mps-panel-title">按项目号（调整 SKU 数前 20，并列出对应主计划员）</h3>
          <div class="mps-table-scroll">
            <table class="mps-table mps-adjust-table mps-adjust-project-table">
              <thead>
                <tr>
                  <th class="align-left">项目号</th>
                  <th class="align-left">主计划员</th>
                  <th>总 SKU</th>
                  <th>有调整</th>
                  <th>调整比例</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in projectAdjustPaged" :key="row.project">
                  <td class="align-left mps-bold">{{ row.project }}</td>
                  <td class="align-left mps-planner-cell">{{ row.planner }}</td>
                  <td>{{ row.total }}</td>
                  <td>{{ row.adjusted }}</td>
                  <td>{{ row.ratio.toFixed(1) }}%</td>
                  <td class="mps-bar-cell">
                    <div class="mps-bar-track">
                      <div class="mps-bar-fill" :style="{ width: `${row.ratio}%` }"></div>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="mps-table-footer">
            <span>共 {{ projectAdjustTotal }} 条</span>
            <MpsPagination
              :page="projectAdjustPage"
              :page-size="projectAdjustPageSize"
              :total="projectAdjustTotal"
              @update:page="projectAdjustPage = $event"
              @update:page-size="projectAdjustPageSize = $event"
            />
          </div>
        </article>
      </div>
    </section>

    <!-- 四、同物料跨工厂明细 -->
    <section v-if="activeSection === 'adj-cross'" id="adj-cross" class="mps-section mps-anchor-section">
      <SectionTitle title="四、同物料跨工厂「一边调增、一边调减」明细" />

      <div class="mps-adjust-mini-grid">
        <article class="mps-adjust-mini-card is-navy">
          <div class="mps-adjust-mini-value">{{ crossSummary.involvedMaterials }}</div>
          <div class="mps-adjust-mini-label">涉及物料数</div>
          <div class="mps-adjust-mini-hint">同物料 ≥2 工厂且一增一减</div>
        </article>
        <article class="mps-adjust-mini-card is-navy">
          <div class="mps-adjust-mini-value">{{ crossSummary.detailRecords }}</div>
          <div class="mps-adjust-mini-label">明细记录数</div>
          <div class="mps-adjust-mini-hint">物料 × 工厂</div>
        </article>
        <article class="mps-adjust-mini-card is-navy">
          <div class="mps-adjust-mini-value mps-adjust-composite">
            <span class="text-up">{{ fmtSignedInt(crossSummary.increase) }}</span>
            <span class="mps-slash">/</span>
            <span class="text-down">{{ fmtSignedInt(crossSummary.decrease) }}</span>
          </div>
          <div class="mps-adjust-mini-label">调增 / 调减 合计（件）</div>
          <div class="mps-adjust-mini-hint">
            净变化 <span :class="crossSummary.net >= 0 ? 'text-up' : 'text-down'">{{ fmtSignedInt(crossSummary.net) }}</span>
          </div>
        </article>
        <article class="mps-adjust-mini-card is-green">
          <div class="mps-adjust-mini-value text-down">{{ crossSummary.exactHedge }} / {{ crossSummary.exactTotal }}</div>
          <div class="mps-adjust-mini-label">精确对冲（净差≈0）</div>
          <div class="mps-adjust-mini-hint">纯产能搬家，无真实增减</div>
        </article>
      </div>

      <h3 class="mps-panel-title mps-subsection-title">4.1 物料级汇总（按调增规模排序）</h3>
      <div class="mps-table-card">
        <MpsFilterBar aria-label="4.1 物料级汇总筛选">
          <MpsFilterSelect v-model="materialCode" label="物料" :options="materialCodeOptions" />
          <MpsFilterSelect v-model="materialDesc" label="描述" :options="descriptionOptions" />
          <MpsFilterSelect v-model="materialProject" label="项目号" :options="materialProjectOptions" />
          <MpsFilterSelect v-model="materialFactory" label="工厂" :options="factoryFilterOptions" />
          <template #actions>
            <button type="button" class="mps-btn-primary" @click="applyMaterialSearch">搜索</button>
            <button type="button" class="mps-btn-reset" @click="resetMaterialSearch">重置</button>
          </template>
        </MpsFilterBar>
        <div class="mps-table-scroll">
          <table class="mps-table mps-adjust-material-table">
            <thead>
              <tr>
                <th>#</th>
                <th class="align-left">物料</th>
                <th class="align-left">物料描述</th>
                <th>项目号</th>
                <th class="align-left">涉及工厂</th>
                <th>调增合计</th>
                <th>调减合计</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, index) in materialPaged" :key="row.id">
                <td>{{ (materialPage - 1) * materialPageSize + index + 1 }}</td>
                <td class="align-left mps-code-nowrap">{{ row.code }}</td>
                <td class="align-left"><div class="mps-clamp-2" :title="row.desc">{{ row.desc }}</div></td>
                <td>{{ row.project }}</td>
                <td class="align-left mps-factories-cell">{{ row.factories }}</td>
                <td class="text-up mps-bold">{{ fmtInt(row.increase) }}</td>
                <td class="text-down mps-bold">{{ fmtInt(row.decrease) }}</td>
              </tr>
              <tr v-if="!materialPaged.length">
                <td colspan="7" class="mps-empty-cell">没有符合条件的物料</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="mps-table-footer">
          <span>共 {{ materialTotal }} 条</span>
          <MpsPagination
            :page="materialPage"
            :page-size="materialPageSize"
            :total="materialTotal"
            @update:page="materialPage = $event"
            @update:page-size="materialPageSize = $event"
          />
        </div>
      </div>

      <h3 class="mps-panel-title mps-subsection-title">4.2 明细（物料 + 工厂 + 上期 / 本期 / 变化）</h3>
      <div class="mps-table-card">
        <MpsFilterBar aria-label="4.2 跨工厂明细筛选">
          <MpsFilterSelect v-model="detailCode" label="物料" :options="materialCodeOptions" />
          <MpsFilterSelect v-model="detailFactory" label="工厂" :options="factoryFilterOptions" />
          <MpsFilterSelect v-model="detailDesc" label="描述" :options="descriptionOptions" />
          <template #actions>
            <button type="button" class="mps-btn-primary" @click="applyDetailSearch">搜索</button>
            <button type="button" class="mps-btn-reset" @click="resetDetailSearch">重置</button>
            <button type="button" class="mps-btn-outline-sm" @click="exportCrossDetails">导出 CSV</button>
          </template>
        </MpsFilterBar>
        <div class="mps-table-scroll">
          <table class="mps-table mps-adjust-detail-table">
            <colgroup>
              <col style="width: 170px" />
              <col style="width: 110px" />
              <col />
              <col style="width: 72px" />
              <col style="width: 86px" />
              <col style="width: 86px" />
              <col style="width: 86px" />
              <col style="width: 50px" />
            </colgroup>
            <thead>
              <tr>
                <th class="align-left">物料</th>
                <th class="align-left">计划工厂</th>
                <th class="align-left">物料描述</th>
                <th>项目号</th>
                <th>上期汇总</th>
                <th>本期汇总</th>
                <th>变化量</th>
                <th>方向</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in detailPaged" :key="row.id">
                <td class="align-left mps-code-nowrap">{{ row.code }}</td>
                <td class="align-left mps-factory-two-line">
                  <div>{{ row.factoryCode }}</div>
                  <div class="mps-factory-sub">{{ row.factoryName }}</div>
                </td>
                <td class="align-left"><div class="mps-clamp-2" :title="row.desc">{{ row.desc }}</div></td>
                <td>{{ row.project }}</td>
                <td>{{ fmtInt(row.previous) }}</td>
                <td>{{ fmtInt(row.current) }}</td>
                <td :class="row.change >= 0 ? 'text-up mps-bold' : 'text-down mps-bold'">
                  {{ fmtSignedInt(row.change) }}
                </td>
                <td>
                  <span class="mps-dir-pill" :class="row.direction === '增' ? 'is-add' : 'is-cut'">
                    {{ row.direction }}
                  </span>
                </td>
              </tr>
              <tr v-if="!detailPaged.length">
                <td colspan="8" class="mps-empty-cell">没有符合条件的明细</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="mps-table-footer">
          <span>共 {{ detailTotal }} 条明细，来自 {{ crossDetailMaterialCount }} 个物料</span>
          <MpsPagination
            :page="detailPage"
            :page-size="detailPageSize"
            :total="detailTotal"
            @update:page="detailPage = $event"
            @update:page-size="detailPageSize = $event"
          />
        </div>
      </div>
    </section>

    <!-- 五、有调整的 SKU 明细 -->
    <section v-if="activeSection === 'adj-sku'" id="adj-sku" class="mps-section mps-anchor-section">
      <SectionTitle title="五、有调整的 SKU 明细" />
      <div class="mps-card mps-sku-card">
        <MpsFilterBar aria-label="SKU 明细筛选">
          <MpsFilterSelect v-model="skuCode" label="编码" :options="skuCodeOptions" />
          <MpsFilterSelect v-model="skuFactory" label="计划工厂" :options="skuFactoryOptions" />
          <MpsFilterSelect v-model="skuDesc" label="描述" :options="skuDescOptions" />
          <MpsFilterSelect v-model="skuProject" label="项目" :options="skuProjectOptions" />
          <MpsFilterSelect v-model="skuPlanner" label="主计划员" :options="skuPlannerOptions" />
          <template #actions>
            <button type="button" class="mps-btn-primary" @click="applySkuSearch">搜索</button>
            <button type="button" class="mps-btn-reset" @click="resetSkuSearch">重置</button>
            <button type="button" class="mps-btn-outline-sm" @click="exportSkus">导出 CSV</button>
          </template>
        </MpsFilterBar>
        <div class="mps-table-card mps-sku-table-card">
          <div class="mps-table-scroll">
            <table class="mps-table mps-sku-table">
              <colgroup>
                <col style="width: 40px" />
                <col style="width: 170px" />
                <col style="width: 96px" />
                <col />
                <col style="width: 68px" />
                <col style="width: 66px" />
                <col style="width: 68px" />
                <col style="width: 58px" />
                <col style="width: 74px" />
                <col style="width: 74px" />
                <col style="width: 68px" />
                <col style="width: 74px" />
              </colgroup>
              <thead>
                <tr>
                  <th>#</th>
                  <th>编码</th>
                  <th>计划工厂</th>
                  <th class="align-left">描述</th>
                  <th>项目</th>
                  <th>产品线</th>
                  <th>主计划员</th>
                  <th>变动天数</th>
                  <th>系统建议</th>
                  <th>调整后</th>
                  <th>差异</th>
                  <th>涉及量</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, index) in skuPaged" :key="row.id">
                  <td>{{ (skuPage - 1) * skuPageSize + index + 1 }}</td>
                  <td class="mps-code-nowrap">{{ row.code }}</td>
                  <td class="mps-factory-two-line">
                    <div>{{ row.factory }}</div>
                    <div class="mps-factory-sub">{{ row.factoryName }}</div>
                  </td>
                  <td class="align-left mps-sku-desc"><div class="mps-clamp-2" :title="row.desc">{{ row.desc }}</div></td>
                  <td>{{ row.project }}</td>
                  <td>{{ row.productLine }}</td>
                  <td>{{ row.planner }}</td>
                  <td>{{ row.changedDays }}</td>
                  <td class="mps-num">{{ fmtInt(row.suggested) }}</td>
                  <td class="mps-num">{{ fmtInt(row.adjusted) }}</td>
                  <td
                    class="mps-num"
                    :class="row.diff > 0 ? 'text-up mps-bold' : row.diff < 0 ? 'text-down mps-bold' : 'mps-muted'"
                  >
                    {{ row.diff === 0 ? '0' : fmtSignedInt(row.diff) }}
                  </td>
                  <td class="mps-num">{{ fmtInt(row.involved) }}</td>
                </tr>
                <tr v-if="!skuPaged.length">
                  <td colspan="12" class="mps-empty-cell">没有符合条件的 SKU</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="mps-table-footer">
            <span>共 {{ skuTotal }} 个有调整的 SKU</span>
            <MpsPagination
              :page="skuPage"
              :page-size="skuPageSize"
              :total="skuTotal"
              @update:page="skuPage = $event"
              @update:page-size="skuPageSize = $event"
            />
          </div>
        </div>
      </div>
    </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import KpiCards from './KpiCards.vue'
import LineChart, { type LineSeries } from './LineChart.vue'
import MpsAnchorNav from './MpsAnchorNav.vue'
import MpsFilterBar from './MpsFilterBar.vue'
import MpsFilterSelect, { type FilterOption } from './MpsFilterSelect.vue'
import MpsPagination from './MpsPagination.vue'
import SectionTitle from './SectionTitle.vue'
import { fmtInt, fmtSignedInt, parseNumber } from '../calc'
import { showMpsToast } from '../toast'
import { usePagination } from '../usePagination'
import { fetchPlanAdjustRatio } from '../mpsApi'
import { toKpiItem, type MpsAdjustResponse } from '../apiTypes'
import type { KpiItem, MpsEntity } from '../types'

const props = defineProps<{ entity: MpsEntity; period: string; refreshKey?: number }>()
const emit = defineEmits<{
  (event: 'loading', value: boolean): void
  (event: 'loaded', value: string): void
}>()

interface AdjustedSkuRow {
  id: number
  code: string
  factory: string
  factoryName: string
  desc: string
  project: string
  productLine: string
  planner: string
  changedDays: number
  suggested: number
  adjusted: number
  diff: number
  involved: number
}

const response = ref<MpsAdjustResponse | null>(null)
const loading = ref(false)
const error = ref('')

const ADJUST_KPIS = computed<KpiItem[]>(() => (response.value?.kpi ?? []).map(toKpiItem))
const ADJUST_PERIOD_LABELS = computed<string[]>(() => response.value?.trend?.labels ?? [])
const ADJUST_CP_TREND = computed<number[]>(() => (response.value?.trend?.cp ?? []).map((value) => parseNumber(value)))
const ADJUST_ALL_TREND = computed<number[]>(() => (response.value?.trend?.all ?? []).map((value) => parseNumber(value)))
const INCONSISTENT_LABELS = computed<string[]>(() => response.value?.inconsistency?.labels ?? [])
const INCONSISTENT_TOTALS = computed<number[]>(() => (response.value?.inconsistency?.totals ?? []).map((value) => parseNumber(value)))
const INCONSISTENT_TIMESHIFT = computed<number[]>(() => (response.value?.inconsistency?.timeshift ?? []).map((value) => parseNumber(value)))
const INCONSISTENT_RATES = computed<number[]>(() => (response.value?.inconsistency?.rates ?? []).map((value) => parseNumber(value)))
const crossSummary = computed(() => {
  const raw = response.value?.crossSummary
  return {
    involvedMaterials: parseNumber(raw?.involvedMaterials),
    detailRecords: parseNumber(raw?.detailRecords),
    increase: parseNumber(raw?.increase),
    decrease: parseNumber(raw?.decrease),
    net: parseNumber(raw?.net),
    exactHedge: parseNumber(raw?.exactHedge),
    exactTotal: parseNumber(raw?.exactTotal),
  }
})

const activeSection = ref('adj-trend')
const lineRows = computed(() =>
  (response.value?.lineSummary ?? []).map((row) => ({
    name: row.name,
    total: parseNumber(row.total),
    adjusted: parseNumber(row.adjusted),
    ratio: parseNumber(row.ratio),
  })),
)
const {
  page: linePage,
  pageSize: linePageSize,
  total: lineTotal,
  paged: linePaged,
} = usePagination(lineRows)

const projectAdjustRows = computed(() =>
  (response.value?.projectSummary ?? []).map((row) => ({
    project: row.project,
    planner: row.planner ?? '',
    total: parseNumber(row.total),
    adjusted: parseNumber(row.adjusted),
    ratio: parseNumber(row.ratio),
  })),
)
const {
  page: projectAdjustPage,
  pageSize: projectAdjustPageSize,
  total: projectAdjustTotal,
  paged: projectAdjustPaged,
} = usePagination(projectAdjustRows)

const adjustAnchors = [
  { id: 'adj-trend', label: '调整比例趋势' },
  { id: 'adj-inconsistent', label: '不一致数据点' },
  { id: 'adj-ranking', label: '分项看谁调得多' },
  { id: 'adj-cross', label: '跨工厂明细' },
  { id: 'adj-sku', label: '有调整 SKU 明细' },
]

const adjustTrendSeries = computed<LineSeries[]>(() => [
  {
    name: 'CP 整机',
    color: '#1f4e9e',
    values: ADJUST_CP_TREND.value,
    area: true,
    showLabels: true,
    labelColor: '#1f3f77',
    labelPosition: 'above',
    labelOffset: -6,
  },
  {
    name: '全部料号',
    color: '#d9534f',
    dashed: true,
    values: ADJUST_ALL_TREND.value,
    showLabels: true,
    labelColor: '#c0392b',
    labelPosition: 'below',
    labelOffset: 13,
  },
])

/* Inconsistent chart */
const INCON = {
  width: 1000,
  height: 360,
  pad: { l: 52, r: 56, t: 30, b: 70 },
  barWidth: 22,
}

const inconInnerW = INCON.width - INCON.pad.l - INCON.pad.r
const inconInnerH = INCON.height - INCON.pad.t - INCON.pad.b
const inconSlot = computed(() => inconInnerW / Math.max(1, INCONSISTENT_LABELS.value.length))
const inconXLabelY = INCON.pad.t + inconInnerH + 16

function inconX(index: number) {
  const slot = inconSlot.value
  return INCON.pad.l + index * slot + slot / 2
}

function makeAxis(maxValue: number, targetIntervals: number) {
  const safeMax = Math.max(1, maxValue * 1.05)
  const rawStep = safeMax / Math.max(1, targetIntervals)
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)))
  const normalized = rawStep / magnitude
  const nice = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10
  const step = nice * magnitude
  const max = Math.ceil(safeMax / step) * step
  const ticks: number[] = []
  for (let value = 0; value <= max + step * 0.001; value += step) {
    ticks.push(Math.round(value * 10000) / 10000)
  }
  return { max, ticks }
}

const inconLeftAxis = computed(() => makeAxis(Math.max(1, ...INCONSISTENT_TOTALS.value), 6))
const inconRightAxis = computed(() => makeAxis(Math.max(1, ...INCONSISTENT_RATES.value), 5))
const inconTicksLeft = computed(() => inconLeftAxis.value.ticks)
const inconTicksRight = computed(() => inconRightAxis.value.ticks)

function inconYLeft(value: number) {
  return INCON.pad.t + inconInnerH * (1 - value / inconLeftAxis.value.max)
}

function inconYRight(value: number) {
  return INCON.pad.t + inconInnerH * (1 - value / inconRightAxis.value.max)
}

function inconTickLabel(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
}

function inconShift(index: number) {
  return INCONSISTENT_TIMESHIFT.value[index] ?? 0
}

function inconTotal(index: number) {
  return INCONSISTENT_TOTALS.value[index] ?? 0
}

const inconLinePath = computed(() =>
  INCONSISTENT_RATES.value.map(
    (value, index) => `${index === 0 ? 'M' : 'L'} ${inconX(index).toFixed(2)} ${inconYRight(value).toFixed(2)}`,
  ).join(' '),
)

/* Section 4.1 & 4.2 filters */
function uniqueFilterOptions(values: string[], allLabel: string): FilterOption[] {
  const seen = new Set<string>()
  const options: FilterOption[] = [{ label: allLabel, value: 'all' }]
  for (const value of values) {
    if (!value || seen.has(value)) continue
    seen.add(value)
    options.push({ label: value, value })
  }
  return options
}

interface CrossFactoryMaterialRow {
  id: number
  code: string
  desc: string
  project: string
  factories: string
  increase: number
  decrease: number
}

interface CrossFactoryDetailRow {
  id: number
  code: string
  factoryCode: string
  factoryName: string
  desc: string
  project: string
  previous: number
  current: number
  change: number
  direction: string
}

const CROSS_FACTORY_MATERIAL_ROWS = computed<CrossFactoryMaterialRow[]>(() =>
  (response.value?.crossMaterials ?? []).map((row) => ({
    id: row.id,
    code: row.code,
    desc: row.desc,
    project: row.project,
    factories: row.factories ?? '',
    increase: parseNumber(row.increase),
    decrease: parseNumber(row.decrease),
  })),
)
const CROSS_FACTORY_DETAILS = computed<CrossFactoryDetailRow[]>(() =>
  (response.value?.crossDetails ?? []).map((row) => ({
    id: row.id,
    code: row.code,
    factoryCode: row.factoryCode,
    factoryName: row.factoryName,
    desc: row.desc,
    project: row.project,
    previous: parseNumber(row.previous),
    current: parseNumber(row.current),
    change: parseNumber(row.change),
    direction: row.direction,
  })),
)

const materialCodeOptions = computed(() =>
  uniqueFilterOptions(
    CROSS_FACTORY_MATERIAL_ROWS.value.map((row) => row.code),
    '全部物料',
  ),
)
const materialProjectOptions = computed(() =>
  uniqueFilterOptions(
    CROSS_FACTORY_MATERIAL_ROWS.value.map((row) => row.project),
    '全部项目',
  ),
)
const factoryFilterOptions = computed<FilterOption[]>(() => {
  const map = new Map<string, string>()
  for (const row of CROSS_FACTORY_DETAILS.value) {
    if (!map.has(row.factoryCode)) map.set(row.factoryCode, row.factoryName)
  }
  return [
    { label: '全部工厂', value: 'all' },
    ...Array.from(map.entries()).map(([code, name]) => ({ label: `${code} ${name}`, value: code })),
  ]
})
const descriptionOptions = computed(() =>
  uniqueFilterOptions(
    CROSS_FACTORY_MATERIAL_ROWS.value.map((row) => row.desc),
    '全部描述',
  ),
)

/* Section 4.1 */
const materialCode = ref('all')
const materialDesc = ref('all')
const materialProject = ref('all')
const materialFactory = ref('all')
const appliedMaterial = reactive({
  code: 'all',
  desc: 'all',
  project: 'all',
  factory: 'all',
})

function applyMaterialSearch() {
  appliedMaterial.code = materialCode.value
  appliedMaterial.desc = materialDesc.value
  appliedMaterial.project = materialProject.value
  appliedMaterial.factory = materialFactory.value
}

function resetMaterialSearch() {
  materialCode.value = 'all'
  materialDesc.value = 'all'
  materialProject.value = 'all'
  materialFactory.value = 'all'
  applyMaterialSearch()
}

const crossMaterialFiltered = computed(() =>
  CROSS_FACTORY_MATERIAL_ROWS.value.filter((row) => {
    if (appliedMaterial.code !== 'all' && row.code !== appliedMaterial.code) return false
    if (appliedMaterial.desc !== 'all' && row.desc !== appliedMaterial.desc) return false
    if (appliedMaterial.project !== 'all' && row.project !== appliedMaterial.project) return false
    if (appliedMaterial.factory !== 'all' && !row.factories.split('、').includes(appliedMaterial.factory)) {
      return false
    }
    return true
  }),
)
const {
  page: materialPage,
  pageSize: materialPageSize,
  total: materialTotal,
  paged: materialPaged,
} = usePagination(crossMaterialFiltered)

watch(crossMaterialFiltered, () => {
  materialPage.value = 1
})


/* Section 4.2 */
const detailCode = ref('all')
const detailFactory = ref('all')
const detailDesc = ref('all')
const appliedDetail = reactive({
  code: 'all',
  factory: 'all',
  desc: 'all',
})

function applyDetailSearch() {
  appliedDetail.code = detailCode.value
  appliedDetail.factory = detailFactory.value
  appliedDetail.desc = detailDesc.value
}

function resetDetailSearch() {
  detailCode.value = 'all'
  detailFactory.value = 'all'
  detailDesc.value = 'all'
  applyDetailSearch()
}

const crossDetailsFiltered = computed(() =>
  CROSS_FACTORY_DETAILS.value.filter((row) => {
    if (appliedDetail.code !== 'all' && row.code !== appliedDetail.code) return false
    if (appliedDetail.factory !== 'all' && row.factoryCode !== appliedDetail.factory) return false
    if (appliedDetail.desc !== 'all' && row.desc !== appliedDetail.desc) return false
    return true
  }),
)
const {
  page: detailPage,
  pageSize: detailPageSize,
  total: detailTotal,
  paged: detailPaged,
} = usePagination(crossDetailsFiltered)

watch(crossDetailsFiltered, () => {
  detailPage.value = 1
})


const crossDetailMaterialCount = computed(
  () => new Set(crossDetailsFiltered.value.map((row) => row.code)).size,
)

function downloadCsv(filename: string, header: string[], rows: (string | number)[][]) {
  const body = [header.join(','), ...rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))]
  const blob = new Blob([`﻿${body.join('\n')}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function exportCrossDetails() {
  if (!crossDetailsFiltered.value.length) {
    showMpsToast('没有可导出的明细')
    return
  }
  downloadCsv(
    '跨工厂调增调减明细.csv',
    ['物料', '计划工厂', '工厂名称', '物料描述', '项目号', '上期汇总', '本期汇总', '变化量', '方向'],
    crossDetailsFiltered.value.map((row) => [
      row.code,
      row.factoryCode,
      row.factoryName,
      row.desc,
      row.project,
      row.previous,
      row.current,
      row.change,
      row.direction,
    ]),
  )
  showMpsToast(`已导出 ${crossDetailsFiltered.value.length} 条明细`)
}

/* Section 5 */
const allSkuRows = computed<AdjustedSkuRow[]>(() =>
  (response.value?.skuRows ?? []).map((row) => ({
    id: row.id,
    code: row.code,
    factory: row.factory,
    factoryName: row.factoryName,
    desc: row.desc,
    project: row.project,
    productLine: row.productLine,
    planner: row.planner,
    changedDays: parseNumber(row.changedDays),
    suggested: parseNumber(row.suggested),
    adjusted: parseNumber(row.adjusted),
    diff: parseNumber(row.diff),
    involved: parseNumber(row.involved),
  })),
)
const skuCode = ref('all')
const skuFactory = ref('all')
const skuDesc = ref('all')
const skuProject = ref('all')
const skuPlanner = ref('all')
const appliedSku = reactive({ code: 'all', factory: 'all', desc: 'all', project: 'all', planner: 'all' })

const skuCodeOptions = computed(() =>
  uniqueFilterOptions(allSkuRows.value.map((row) => row.code), '全部编码'),
)
const skuFactoryOptions = computed<FilterOption[]>(() => {
  const map = new Map<string, string>()
  for (const row of allSkuRows.value) {
    if (!map.has(row.factory)) map.set(row.factory, row.factoryName)
  }
  return [
    { label: '全部计划工厂', value: 'all' },
    ...Array.from(map.entries()).map(([code, name]) => ({ label: `${code} ${name}`, value: code })),
  ]
})
const skuDescOptions = computed(() =>
  uniqueFilterOptions(allSkuRows.value.map((row) => row.desc), '全部描述'),
)
const skuProjectOptions = computed(() =>
  uniqueFilterOptions(allSkuRows.value.map((row) => row.project), '全部项目'),
)
const skuPlannerOptions = computed(() =>
  uniqueFilterOptions(allSkuRows.value.map((row) => row.planner), '全部主计划员'),
)

function applySkuSearch() {
  appliedSku.code = skuCode.value
  appliedSku.factory = skuFactory.value
  appliedSku.desc = skuDesc.value
  appliedSku.project = skuProject.value
  appliedSku.planner = skuPlanner.value
}

function resetSkuSearch() {
  skuCode.value = 'all'
  skuFactory.value = 'all'
  skuDesc.value = 'all'
  skuProject.value = 'all'
  skuPlanner.value = 'all'
  applySkuSearch()
}

const filteredSkus = computed<AdjustedSkuRow[]>(() => {
  return allSkuRows.value.filter((row) => {
    if (appliedSku.code !== 'all' && row.code !== appliedSku.code) return false
    if (appliedSku.factory !== 'all' && row.factory !== appliedSku.factory) return false
    if (appliedSku.desc !== 'all' && row.desc !== appliedSku.desc) return false
    if (appliedSku.project !== 'all' && row.project !== appliedSku.project) return false
    if (appliedSku.planner !== 'all' && row.planner !== appliedSku.planner) return false
    return true
  })
})
const {
  page: skuPage,
  pageSize: skuPageSize,
  total: skuTotal,
  paged: skuPaged,
} = usePagination(filteredSkus)

watch(filteredSkus, () => {
  skuPage.value = 1
})

function exportSkus() {
  if (!filteredSkus.value.length) {
    showMpsToast('没有可导出的 SKU')
    return
  }
  downloadCsv(
    '有调整的SKU明细.csv',
    ['编码', '计划工厂', '工厂名称', '描述', '项目', '产品线', '主计划员', '变动天数', '系统建议', '调整后', '差异', '涉及量'],
    filteredSkus.value.map((row) => [
      row.code,
      row.factory,
      row.factoryName,
      row.desc,
      row.project,
      row.productLine,
      row.planner,
      row.changedDays,
      row.suggested,
      row.adjusted,
      row.diff,
      row.involved,
    ]),
  )
  showMpsToast(`已导出 ${filteredSkus.value.length} 条 SKU 明细`)
}

async function load() {
  if (!props.period) return
  loading.value = true
  emit('loading', true)
  error.value = ''
  try {
    const data = await fetchPlanAdjustRatio(props.entity, props.period)
    response.value = data
    emit('loaded', data.updatedAt ?? '')
  } catch (ex) {
    const message = ex instanceof Error ? ex.message : '加载主计划调整比例数据失败'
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
