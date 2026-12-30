<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { NPagination } from "naive-ui";
import { api } from "../api";
import { numberTextRounded } from "../boards/assets";
import PageSpin from "../components/PageSpin.vue";

const DATASET = {
  periods: "project_plan_periods",
  projects: "project_plan_projects",
  rows: "project_plan_rows",
};
const BUCKETS = [
  "W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8", "W9",
  "M1", "M2", "M3", "M4", "M5", "M6", "M7",
] as const;
const QTY_KEYS = BUCKETS.map((_, index) => `bk_qty_${String(index + 1).padStart(3, "0")}`);

type PlanRow = Record<string, unknown> & { typeLead: boolean; typeSpan: number; typeTail: boolean; typeIndex: number };

const periods = ref<string[]>([]);
const projects = ref<string[]>([]);
const period = ref("");
const project = ref("");
const appliedPeriod = ref("");
const appliedProject = ref("");
const page = ref(1);
const pageProjects = ref<string[]>([]);
const rows = ref<PlanRow[]>([]);
const loading = ref(false);
const error = ref("");
const datasetIds = ref<Record<string, number>>({});
const openSelect = ref<"period" | "project" | "">("");
const projectChoices = computed(() => [
  { value: "", label: "全部" },
  ...projects.value.map((item) => ({ value: item || "__empty__", label: projectLabel(item) })),
]);
const projectText = computed(() => projectChoices.value.find((item) => item.value === project.value)?.label || "全部");

const pageCount = computed(() => pageProjects.value.length);
const currentProject = computed(() => pageProjects.value[page.value - 1] ?? "");

function projectLabel(code: string) {
  return code || "（空）";
}

function projectParam(code: string) {
  return code || "__empty__";
}

function withTypeSpans(list: Record<string, unknown>[]): PlanRow[] {
  let typeIndex = -1;
  return list.map((row, index) => {
    const type = String(row.planning_type ?? "");
    const lead = index === 0 || String(list[index - 1].planning_type ?? "") !== type;
    if (lead) typeIndex += 1;
    let span = 1;
    if (lead) {
      while (index + span < list.length && String(list[index + span].planning_type ?? "") === type) span += 1;
    }
    const tail = index === list.length - 1 || String(list[index + 1].planning_type ?? "") !== type;
    return { ...row, typeLead: lead, typeSpan: span, typeTail: tail, typeIndex };
  });
}

async function resolveDatasets() {
  if (datasetIds.value.periods && datasetIds.value.projects && datasetIds.value.rows) return;
  const next: Record<string, number> = {};
  for (const item of await api.listDatasets()) next[item.name] = item.id;
  if (!next[DATASET.periods] || !next[DATASET.projects] || !next[DATASET.rows]) {
    throw new Error("项目计划一览表数据集未注册");
  }
  datasetIds.value = {
    periods: next[DATASET.periods],
    projects: next[DATASET.projects],
    rows: next[DATASET.rows],
  };
}

async function loadProjects() {
  if (!period.value) {
    projects.value = [];
    project.value = "";
    return;
  }
  const { rows: list } = await api.runDataset(datasetIds.value.projects, {}, {
    planning_period_code: period.value,
  });
  projects.value = (list || []).map((row) => String(row.project_code ?? "").trim());
  const selected = project.value === "__empty__" ? "" : project.value;
  if (project.value && !projects.value.includes(selected)) project.value = "";
}

async function loadPage() {
  if (!appliedPeriod.value || !pageProjects.value.length) {
    rows.value = [];
    return;
  }
  if (page.value > pageProjects.value.length) page.value = pageProjects.value.length;
  const code = pageProjects.value[page.value - 1] ?? "";
  const { rows: list } = await api.runDataset(datasetIds.value.rows, {}, {
    planning_period_code: appliedPeriod.value,
    project_code: projectParam(code),
  });
  rows.value = withTypeSpans(list || []);
}

async function load(resetPage = false) {
  if (loading.value) return;
  loading.value = true;
  error.value = "";
  try {
    await resolveDatasets();
    if (!periods.value.length) {
      const { rows: list } = await api.runDataset(datasetIds.value.periods);
      periods.value = (list || [])
        .map((row) => String(row.planning_period_code ?? "").trim())
        .filter(Boolean);
      if (!periods.value.includes(period.value)) period.value = periods.value[0] ?? "";
    }
    await loadProjects();
    appliedPeriod.value = period.value;
    appliedProject.value = project.value;
    const selected = appliedProject.value === "__empty__" ? "" : appliedProject.value;
    pageProjects.value = appliedProject.value ? [selected] : [...projects.value];
    if (resetPage) page.value = 1;
    await loadPage();
  } catch (e) {
    rows.value = [];
    pageProjects.value = [];
    error.value = e instanceof Error ? e.message : "查询失败";
  } finally {
    loading.value = false;
  }
}

function onRefresh() {
  periods.value = [];
  void load(true);
}

async function onPeriodChange() {
  project.value = "";
  try {
    await resolveDatasets();
    await loadProjects();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "项目列表加载失败";
  }
}

function onPage(next: number) {
  page.value = next;
  loading.value = true;
  error.value = "";
  loadPage()
    .catch((e) => {
      rows.value = [];
      error.value = e instanceof Error ? e.message : "查询失败";
    })
    .finally(() => {
      loading.value = false;
    });
}

function toggleSelect(key: "period" | "project") {
  if (loading.value) return;
  openSelect.value = openSelect.value === key ? "" : key;
}

function pickPeriod(value: string) {
  openSelect.value = "";
  if (period.value === value) return;
  period.value = value;
  void onPeriodChange();
}

function pickProject(value: string) {
  project.value = value;
  openSelect.value = "";
}

function closeSelect(event: MouseEvent) {
  if (!(event.target as HTMLElement).closest(".plan-select")) openSelect.value = "";
}

onMounted(() => {
  document.addEventListener("click", closeSelect);
  void load(true);
});
onBeforeUnmount(() => {
  document.removeEventListener("click", closeSelect);
});
</script>

<template>
  <PageSpin :show="false" fill content-class="report-view">
    <Teleport defer to="#workspace-actions">
      <span class="spacer"></span>
      <button :disabled="loading" @click="onRefresh">刷新数据</button>
    </Teleport>
    <header class="report-heading">
      <div>
        <h1>项目计划一览表</h1>
        <p>按项目查看各计划类型、需求对象在 W1-W9、M1-M7 的计划数量。</p>
      </div>
      <form class="report-filters" @submit.prevent="load(true)">
        <label
          >期次编码
          <div class="plan-select" @click.stop @keydown.esc="openSelect = ''">
            <button type="button" class="plan-select-btn" :disabled="loading" aria-haspopup="listbox" :aria-expanded="openSelect === 'period'" @click="toggleSelect('period')">
              {{ period }}
            </button>
            <ul v-if="openSelect === 'period'" class="plan-select-menu" :class="{ 'is-scroll': periods.length > 10 }" role="listbox">
              <li
                v-for="item in periods"
                :key="item"
                role="option"
                :aria-selected="item === period"
                :class="{ on: item === period }"
                @mousedown.prevent.stop="pickPeriod(item)"
              >{{ item }}</li>
            </ul>
          </div>
        </label>
        <label
          >项目
          <div class="plan-select" @click.stop @keydown.esc="openSelect = ''">
            <button type="button" class="plan-select-btn" :disabled="loading || !period" aria-haspopup="listbox" :aria-expanded="openSelect === 'project'" @click="toggleSelect('project')">
              {{ projectText }}
            </button>
            <ul v-if="openSelect === 'project'" class="plan-select-menu" :class="{ 'is-scroll': projectChoices.length > 10 }" role="listbox">
              <li
                v-for="item in projectChoices"
                :key="item.value || '_all'"
                role="option"
                :aria-selected="item.value === project"
                :class="{ on: item.value === project }"
                @mousedown.prevent.stop="pickProject(item.value)"
              >{{ item.label }}</li>
            </ul>
          </div>
        </label>
        <button class="primary" :disabled="loading || !period">查询</button>
      </form>
    </header>
    <p v-if="error" class="banner" role="alert">{{ error }}</p>
    <section class="report-box plan-result" :class="{ 'is-refresh': loading }">
      <div class="report-scroll plan-scroll">
        <table class="weekly-table plan-table">
          <thead>
            <tr>
              <th class="plan-center-col">项目</th>
              <th class="plan-center-col">计划类型</th>
              <th class="plan-center-col">需求对象</th>
              <th v-for="item in BUCKETS" :key="item">{{ item }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!rows.length">
              <td :colspan="BUCKETS.length + 3">{{ loading ? "加载中…" : "暂无数据" }}</td>
            </tr>
            <tr v-for="(row, index) in rows" :key="index" :class="{ 'plan-type-alt': row.typeIndex % 2 === 1, 'plan-type-end': row.typeTail }">
              <td class="plan-center-col">{{ row.project_code }}</td>
              <td v-if="row.typeLead" :rowspan="row.typeSpan" class="plan-center-col plan-type-end-cell">{{ row.planning_type }}</td>
              <td class="plan-center-col">{{ row.demand_object }}</td>
              <td v-for="key in QTY_KEYS" :key="key">{{ numberTextRounded(row[key]) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="detail-pager">
        <span class="detail-total">
          项目 {{ currentProject ? currentProject : pageCount ? "（空）" : "—" }} · 共 {{ pageCount }} 个项目
        </span>
        <n-pagination
          :page="page"
          :page-size="1"
          :item-count="pageCount"
          :page-slot="5"
          @update:page="onPage"
        />
      </div>
      <div class="chart-veil" role="status" aria-live="polite" aria-label="正在加载项目计划数据">
        <div class="chart-veil-ring" />
        <div class="chart-veil-text"><em>LOAD</em> · 正在加载 项目计划 数据</div>
      </div>
    </section>
  </PageSpin>
</template>

<style scoped>
.plan-select { position: relative; min-width: 110px; max-width: 190px; }
.plan-select-btn {
  width: 100%;
  min-height: 28px;
  padding: 2px 22px 2px 8px;
  text-align: left;
  font-size: 13px;
  background-color: #fff;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%23657589' stroke-width='1.4'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 8px center;
}
.plan-select-btn:hover { background-color: #eef2f7; }
.plan-select-btn:disabled { background-color: #f3f5f9; }
.plan-select-menu {
  position: absolute;
  z-index: 8;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  margin: 0;
  padding: 4px 0;
  list-style: none;
  background: #fff;
  border: 1px solid var(--color-border-strong);
  border-radius: 6px;
  box-shadow: 0 8px 20px rgb(15 23 42 / 8%);
}
.plan-select-menu.is-scroll { max-height: calc(10px + 10 * 28px); overflow-y: auto; }
.plan-select-menu li { height: 28px; padding: 0 10px; line-height: 28px; cursor: pointer; }
.plan-select-menu li:hover,
.plan-select-menu li.on { background: #f2f6ff; color: #3462d9; }
.plan-result { position: relative; }
.plan-result.is-refresh .plan-scroll,
.plan-result.is-refresh .detail-pager { opacity: 0.35; transition: opacity 0.35s ease; }
.chart-veil {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  background: rgba(255, 255, 255, 0.72);
  backdrop-filter: blur(2px);
  -webkit-backdrop-filter: blur(2px);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.35s cubic-bezier(0.4, 0, 0.2, 1);
}
.plan-result.is-refresh .chart-veil { opacity: 1; pointer-events: auto; }
.chart-veil-ring {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 2px solid rgba(110, 231, 255, 0.15);
  border-top-color: #6ee7ff;
  border-right-color: rgba(47, 107, 255, 0.85);
  box-shadow: 0 0 20px rgba(47, 107, 255, 0.35);
  animation: plan-load-orbit 0.9s linear infinite;
}
.chart-veil-text { font-size: 12px; color: #526178; letter-spacing: 0.08em; }
.chart-veil-text em { font-style: normal; color: #2f6bff; }
@keyframes plan-load-orbit { to { transform: rotate(360deg); } }
.plan-scroll { max-height: calc(100vh - 260px); }
.plan-table { width: 100% !important; min-width: max-content !important; table-layout: auto !important; }
.plan-table :is(th, td) { min-width: 62px; text-align: right; }
.plan-table .plan-center-col { text-align: center; vertical-align: middle; min-width: 120px; }
.plan-table tbody tr.plan-type-alt td { background: #f4f7fb; }
.plan-table tbody tr.plan-type-end td,
.plan-table tbody td.plan-type-end-cell { border-bottom: 1px solid #b7c4d6; }
.plan-table tbody tr:hover td { background: #eaf1ff; }
.detail-pager { display: flex; justify-content: flex-end; align-items: center; gap: 12px; margin-top: 12px; }
.detail-total { color: #64748b; font-size: 13px; white-space: nowrap; }
.detail-pager :deep(.n-pagination) { justify-content: flex-end; }
</style>
