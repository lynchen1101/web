<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import { useRoute } from "vue-router";
import { NPagination } from "naive-ui";
import { api } from "../api";
import { notifyEmbedReady } from "../embed";
import { DETAIL_TABS, buildDetailRows, buildOperations, buildSopDetailRows, detailCellText } from "../boards/operations";
import ReportChart from "../boards/ReportChart.vue";
import { numberTextRounded } from "../boards/assets";
import PageSpin from "../components/PageSpin.vue";

const DATASET = {
  periods: "ops_consistency_periods",
  buckets: "ops_consistency_buckets",
  top5: "ops_consistency_gross_top5",
  details: "ops_consistency_details",
};
const PAGE_SIZES = [10, 50, 100, 200];

const id = Number(useRoute().params.id);
const periods = ref<string[]>([]);
const period = ref("");
const applied = ref("");
const loading = ref(false);
const error = ref("");
const report = shallowRef<ReturnType<typeof buildOperations>>();
const demandView = ref<"table" | "trend">("trend");
const datasetIds = ref<Record<string, number>>({});
const detailTab = ref<(typeof DETAIL_TABS)[number]["type"]>(DETAIL_TABS[0].type);
const sopDetail = computed(() => detailTab.value === "S&OP");
const detailColspan = computed(() => report.value!.periods.length + 2 + (sopDetail.value ? 1 : 0));
const detailPage = ref(1);
const detailPageSize = ref(10);
const detailTotal = ref(0);
const detailRows = ref<ReturnType<typeof buildDetailRows>["rows"]>([]);
const detailLoading = ref(false);
const detailError = ref("");

const detailDemand = computed(() => DETAIL_TABS.find(item => item.type === detailTab.value)?.demand ?? DETAIL_TABS[0].demand);

function lastPeriodOf(current: string) {
  const index = periods.value.indexOf(current);
  return index >= 0 ? periods.value[index + 1] ?? "" : "";
}

async function resolveDatasets() {
  if (datasetIds.value.periods && datasetIds.value.buckets && datasetIds.value.top5 && datasetIds.value.details) return;
  const attached = await api.listReportDatasets(id);
  const next: Record<string, number> = {};
  for (const item of attached) next[item.name] = item.id;
  if (!next[DATASET.periods] || !next[DATASET.buckets] || !next[DATASET.top5] || !next[DATASET.details]) {
    throw new Error("运营一致性数据集未挂接");
  }
  datasetIds.value = {
    periods: next[DATASET.periods],
    buckets: next[DATASET.buckets],
    top5: next[DATASET.top5],
    details: next[DATASET.details],
  };
}

async function loadDetails() {
  if (!applied.value || !datasetIds.value.details || !report.value) return;
  detailLoading.value = true;
  detailError.value = "";
  try {
    const paging = {
      planning_period_code: applied.value,
      page: String(detailPage.value),
      page_size: String(detailPageSize.value),
    };
    let built: ReturnType<typeof buildDetailRows>;
    if (sopDetail.value) {
      const [current, last] = await Promise.all([
        api.runDataset(datasetIds.value.details, {}, { ...paging, demand_type: "本期S&OP" }),
        api.runDataset(datasetIds.value.details, {}, { ...paging, demand_type: "上期S&OP" }),
      ]);
      built = buildSopDetailRows(current.rows || [], last.rows || [], report.value.periods);
    } else {
      built = buildDetailRows(
        (await api.runDataset(datasetIds.value.details, {}, { ...paging, demand_type: detailDemand.value })).rows || [],
        report.value.periods,
      );
    }
    detailRows.value = built.rows;
    detailTotal.value = built.total;
  } catch (e) {
    detailRows.value = [];
    detailTotal.value = 0;
    detailError.value = e instanceof Error ? e.message : "明细加载失败";
  } finally {
    detailLoading.value = false;
  }
}

async function load(refresh = false) {
  if (loading.value) return;
  loading.value = true;
  error.value = "";
  try {
    await resolveDatasets();
    if (refresh || !periods.value.length) {
      const { rows } = await api.runDataset(datasetIds.value.periods);
      periods.value = (rows || [])
        .map((row) => String(row.planning_period_code ?? "").trim())
        .filter(Boolean);
      if (!periods.value.includes(period.value)) period.value = periods.value[0] ?? "";
    }
    if (!period.value) {
      report.value = undefined;
      applied.value = "";
      detailRows.value = [];
      detailTotal.value = 0;
      return;
    }
    const last = lastPeriodOf(period.value);
    const [buckets, top5] = await Promise.all([
      api.runDataset(datasetIds.value.buckets, {}, {
        planning_period_code: period.value,
        last_planning_period_code: last,
      }),
      api.runDataset(datasetIds.value.top5, {}, {
        planning_period_code: period.value,
      }),
    ]);
    report.value = buildOperations(buckets.rows || [], top5.rows || [], period.value, last);
    applied.value = period.value;
    detailPage.value = 1;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "报表加载失败";
  } finally {
    loading.value = false;
  }
}

function onDetailTab(type: (typeof DETAIL_TABS)[number]["type"]) {
  if (detailTab.value === type) return;
  detailTab.value = type;
  detailPage.value = 1;
}

function onDetailPageSize(size: number) {
  detailPageSize.value = size;
  detailPage.value = 1;
}

watch([detailTab, detailPage, detailPageSize, applied], () => {
  if (applied.value && report.value) loadDetails();
});

onMounted(() => {
  load();
  requestAnimationFrame(() => notifyEmbedReady(`/operations/${id}`));
});
</script>

<template>
  <PageSpin :show="loading" fill content-class="report-view">
    <Teleport defer to="#workspace-actions">
      <span class="spacer"></span>
      <button :disabled="loading" @click="load(true)">刷新数据</button>
    </Teleport>
    <header class="report-heading">
      <div>
        <h1>运营一致性报表</h1>
        <p>对比主需求、主计划和物料需求，跟踪各期计划变化。</p>
      </div>
      <form class="report-filters" @submit.prevent="load()">
        <label
          >期次<select v-model="period" :disabled="loading">
            <option v-for="item in periods" :key="item">{{ item }}</option>
          </select></label
        >
        <button class="primary" :disabled="loading">
          {{ loading ? "查询中…" : "查询" }}
        </button>
      </form>
    </header>
    <p v-if="error" class="banner" role="alert">{{ error }}</p>
    <template v-else-if="report">
      <div class="report-metrics">
        <article v-for="kpi in report.kpis" :key="kpi.label" class="report-box">
          <span>{{ kpi.label }}</span
          ><strong>{{ kpi.value }}</strong
          ><small>{{ kpi.hint }}</small>
          <svg v-if="kpi.points" viewBox="0 0 80 32" aria-label="周趋势">
            <polyline
              :points="kpi.points"
              stroke="#20a682"
              stroke-width="1.8"
              fill="none"
            />
          </svg>
        </article>
      </div>
      <section class="report-box demand-chart">
        <div class="demand-chart-heading">
          <h3>需求走势</h3>
          <button class="view-toggle" :title="demandView === 'table' ? '切换为折线图' : '切换为表格'" :aria-label="demandView === 'table' ? '切换为折线图' : '切换为表格'" @click="demandView = demandView === 'table' ? 'trend' : 'table'">
            <svg v-if="demandView === 'table'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 19h18M4 16l5-6 4 3 7-9"/></svg>
            <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M10 4v16"/></svg>
          </button>
        </div>
        <div v-if="demandView === 'table'" class="report-scroll">
          <table class="weekly-table">
            <thead>
              <tr><th rowspan="2">计划类型</th><th v-if="report.weeks.length" :colspan="report.weeks.length">周次</th><th v-if="report.months.length" :colspan="report.months.length">月次</th></tr>
              <tr><th v-for="item in report.periods" :key="item">{{ item }}</th></tr>
            </thead>
            <tbody><tr v-for="row in report.weeklyRows" :key="row.type"><td>{{ row.type }}</td><td v-for="(value, i) in row.values" :key="i">{{ numberTextRounded(value) }}</td></tr></tbody>
          </table>
        </div>
        <ReportChart v-else :chart="report.weeklyChart" hide-title />
      </section>
      <div class="report-pair demand-comparison-pair">
        <ReportChart
          v-for="chart in report.charts"
          :key="chart.title"
          :chart="chart"
        />
      </div>
      <section class="report-box detail-box">
        <div class="demand-chart-heading">
          <h3>明细</h3>
        </div>
        <nav class="report-tabs" role="tablist" aria-label="明细计划类型">
          <button
            v-for="item in DETAIL_TABS"
            :key="item.type"
            type="button"
            role="tab"
            :class="{ active: detailTab === item.type }"
            :aria-selected="detailTab === item.type"
            @click="onDetailTab(item.type)"
          >{{ item.type }}</button>
        </nav>
        <p v-if="detailError" class="banner" role="alert">{{ detailError }}</p>
        <div v-else class="report-scroll detail-scroll" :class="{ 'detail-scroll-y': detailRows.length > 10, 'detail-scroll-sop': sopDetail }">
          <table class="weekly-table" :class="{ 'sop-detail-table': sopDetail }">
            <thead>
              <tr>
                <th rowspan="2">物料</th>
                <th rowspan="2">供应单元</th>
                <th v-if="sopDetail" rowspan="2">维度</th>
                <th v-if="report.weeks.length" :colspan="report.weeks.length">周次</th>
                <th v-if="report.months.length" :colspan="report.months.length">月次</th>
              </tr>
              <tr><th v-for="item in report.periods" :key="item">{{ item }}</th></tr>
            </thead>
            <tbody>
              <tr v-if="!detailRows.length"><td :colspan="detailColspan">{{ detailLoading ? "加载中…" : "暂无明细" }}</td></tr>
              <tr
                v-for="row in detailRows"
                :key="row.material + row.supply_unit_code + (row.dimension ?? '')"
                :class="{ 'sop-pair-row': sopDetail, 'sop-pair-row-last': sopDetail && row.pairTail }"
              >
                <td v-if="!sopDetail || row.pairLead" :rowspan="sopDetail && row.pairLead ? 2 : undefined" class="detail-pair-col">{{ row.material }}</td>
                <td v-if="!sopDetail || row.pairLead" :rowspan="sopDetail && row.pairLead ? 2 : undefined" class="detail-pair-col">{{ row.supply_unit_code }}</td>
                <td v-if="sopDetail" class="detail-dimension-col">{{ row.dimension }}</td>
                <td v-for="(value, i) in row.values" :key="i" class="detail-qty-col">{{ detailCellText(row, value) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="detail-pager">
          <span class="detail-total">共 {{ detailTotal }} 条</span>
          <n-pagination
            v-model:page="detailPage"
            :page-size="detailPageSize"
            :item-count="detailTotal"
            :page-slot="5"
            show-size-picker
            :page-sizes="PAGE_SIZES"
            @update:page-size="onDetailPageSize"
          />
        </div>
      </section>
    </template>
    <p v-else-if="!loading" class="report-box">当前没有可展示的期次。</p>
  </PageSpin>
</template>

<style scoped>
.demand-comparison-pair { display: grid; grid-template-columns: minmax(240px, 1fr) minmax(0, 2fr); }
@media (max-width: 800px) { .demand-comparison-pair { grid-template-columns: minmax(0, 1fr); } }
.demand-chart-heading { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.demand-chart-heading h3 { margin: 0; }
.view-toggle { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; padding: 6px; color: #507ff7; border: 1px solid #dbe4f5; border-radius: 6px; background: #f5f8ff; cursor: pointer; }
.view-toggle svg { position: static; width: 20px; height: 20px; }
.weekly-table { width: 100% !important; min-width: max-content !important; table-layout: auto !important; }
.weekly-table :is(th, td) { min-width: 62px; }
.weekly-table :is(th, td) { text-align: right; }
.weekly-table:not(.sop-detail-table) thead tr:first-child th:first-child,
.weekly-table:not(.sop-detail-table) tbody td:first-child { text-align: left; min-width: 150px; }
.weekly-table:not(.sop-detail-table) thead tr:first-child th:nth-child(2),
.weekly-table:not(.sop-detail-table) tbody td:nth-child(2) { text-align: left; min-width: 100px; }
.detail-scroll-sop .sop-detail-table thead tr:first-child th:nth-child(1),
.detail-scroll-sop .sop-detail-table thead tr:first-child th:nth-child(2),
.detail-scroll-sop .sop-detail-table .detail-pair-col {
  text-align: center;
  vertical-align: middle;
  min-width: 120px;
}
.detail-scroll-sop .sop-detail-table thead tr:first-child th:nth-child(3),
.detail-scroll-sop .sop-detail-table .detail-dimension-col {
  width: 52px;
  min-width: 52px;
  max-width: 52px;
  text-align: center;
  vertical-align: middle;
  white-space: nowrap;
}
.detail-scroll-sop .sop-detail-table tbody tr.sop-pair-row td {
  height: 36px;
  line-height: 36px;
  padding-block: 0;
  vertical-align: middle;
  box-sizing: border-box;
}
.detail-scroll-sop .sop-detail-table tbody tr.sop-pair-row .detail-qty-col {
  line-height: 1.25;
}
.detail-scroll-sop .sop-detail-table tbody tr.sop-pair-row-last td {
  border-bottom: 1px solid #e8edf4;
}
.detail-scroll-sop.report-scroll .sop-detail-table .detail-pair-col {
  width: auto;
}
.detail-scroll-sop.report-scroll .sop-detail-table .detail-dimension-col {
  width: 52px;
  min-width: 52px;
  max-width: 52px;
}
.detail-box .report-tabs { margin-bottom: 12px; }
.detail-scroll { margin-top: 4px; height: 424px; overflow-x: scroll; overflow-y: hidden; }
.detail-scroll-y { overflow-y: scroll; }
.detail-scroll::-webkit-scrollbar { width: 10px; height: 10px; }
.detail-scroll::-webkit-scrollbar-thumb { background: #94a3b8; border-radius: 6px; }
.detail-scroll .weekly-table th { padding-block: 4px; height: 32px; }
.detail-scroll .weekly-table td { height: 35px; line-height: 18px; }
.detail-pager { display: flex; justify-content: flex-end; align-items: center; gap: 12px; margin-top: 12px; }
.detail-total { color: #64748b; font-size: 13px; white-space: nowrap; }
.detail-pager :deep(.n-pagination) { justify-content: flex-end; }

svg {
  position: absolute;
  width: 28%;
  right: 14px;
  top: 36%;
}
.report-scroll table {
  table-layout: fixed;
  width: max-content;
  min-width: 0;
}
.report-scroll th {
  text-align: center;
}
.report-scroll :is(td, th) {
  width: 72px;
  padding: 7px 8px;
}
thead tr:nth-child(2) th {
  top: 32px;
}
thead tr:first-child th {
  height: 32px;
}
tbody td {
  background: white;
}
</style>
