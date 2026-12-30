<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import * as echarts from "echarts";
import { api } from "../api";
import {
  DETAIL_TABS,
  TREND_ROWS,
  buildDetailRows,
  buildOperations,
  buildSopDetailRows,
  detailCellText,
} from "../boards/operations";
import { numberTextRounded, roundQty } from "../boards/assets";
import { findOperationsPath } from "../navigation";

const DATASET = {
  periods: "ops_consistency_periods",
  buckets: "ops_consistency_buckets",
  top5: "ops_consistency_gross_top5",
  details: "ops_consistency_details",
};

const PLAN_COLORS: Record<string, string> = {
  "上期S&OP": "#7f93b3",
  "本期S&OP": "#00e5ff",
  MDS: "#3dffb0",
  MPS: "#ffb020",
  加工计划: "#b794ff",
  物料毛需求: "#4da3ff",
  物料净需求: "#ff6b8a",
};

type ChartKey = "trend" | "compare" | "align" | "top";
const CHART_TITLES: Record<ChartKey, string> = {
  trend: "需求走势 · 本期全计划类型",
  compare: "毛需求 / 净需求 · 本期对照上期",
  align: "近周对齐 · S&OP / MDS / MPS / 加工计划",
  top: "毛需求构成 TOP",
};

const reportId = ref(Number(new URLSearchParams(location.search).get("id") || 0));
const periods = ref<string[]>([]);
const period = ref("");
const lastPeriod = ref("");
const loading = ref(false);
const error = ref("");
const clock = ref("");
const weekday = ref("");
const report = shallowRef<ReturnType<typeof buildOperations>>();
const bucketRows = ref<Record<string, unknown>[]>([]);
const topRows = ref<{ material: string; bucket_qty: number }[]>([]);
const datasetIds = ref<Record<string, number>>({});
const detailOpen = ref(false);
const detailPhase = ref<"idle" | "opening" | "open" | "closing">("idle");
const detailToggle = ref<HTMLElement>();
const detailExpandPanel = ref<HTMLElement>();
const detailTab = ref<(typeof DETAIL_TABS)[number]["type"]>("S&OP");
const detailRows = ref<ReturnType<typeof buildDetailRows>["rows"]>([]);
const detailTotal = ref(0);
const detailLoading = ref(false);
const sopDetail = computed(() => detailTab.value === "S&OP");
const detailColspan = computed(() => (report.value?.periods.length ?? 0) + 2 + (sopDetail.value ? 1 : 0));
const screenRoot = ref<HTMLElement>();
const trendEl = ref<HTMLElement>();
const compareEl = ref<HTMLElement>();
const alignEl = ref<HTMLElement>();
const topEl = ref<HTMLElement>();
const charts: Partial<Record<ChartKey, echarts.ECharts>> = {};
const expandedKey = ref<ChartKey | "">("");
const expandPhase = ref<"idle" | "opening" | "open" | "closing">("idle");
const expandPanel = ref<HTMLElement>();
const expandHost = ref<HTMLElement>();
let expandChart: echarts.ECharts | undefined;
let expandObs: ResizeObserver | undefined;
let sourceRect: DOMRect | null = null;
let detailSourceRect: DOMRect | null = null;
let expandTimer = 0;
let clockTimer = 0;
let detailSeq = 0;
let resizeObs: ResizeObserver | undefined;

const detailDemand = computed(
  () => DETAIL_TABS.find((item) => item.type === detailTab.value)?.demand ?? "毛需求",
);

function lastPeriodOf(current: string) {
  const index = periods.value.indexOf(current);
  return index >= 0 ? periods.value[index + 1] ?? "" : "";
}

function sumPlan(plan: string, code: string) {
  return bucketRows.value
    .filter((row) => String(row.plan_type) === plan && String(row.planning_period_code) === code)
    .reduce((total, row) => total + roundQty(row.bucket_qty), 0);
}

function seriesOf(plan: string, code: string, columns: string[]) {
  const sums = new Map<string, number>();
  for (const row of bucketRows.value) {
    if (String(row.plan_type) !== plan || String(row.planning_period_code) !== code) continue;
    const title = String(row.bucket_title ?? "");
    sums.set(title, (sums.get(title) ?? 0) + roundQty(row.bucket_qty));
  }
  return columns.map((key) => sums.get(key) ?? 0);
}

function pct(part: number, base: number) {
  if (!base) return "—";
  return `${((part / base) * 100).toFixed(1)}%`;
}

function deltaText(current: number, last: number) {
  if (!last) return "上期无对照";
  const change = ((current - last) / last) * 100;
  const sign = change > 0 ? "+" : "";
  return `${sign}${change.toFixed(1)}%`;
}

function deltaClass(current: number, last: number) {
  if (!last) return "";
  return current - last > 0 ? "up" : current - last < 0 ? "down" : "";
}

const metrics = computed(() => {
  const current = period.value;
  const last = lastPeriod.value;
  const gross = sumPlan("毛需求", current);
  const net = sumPlan("净需求", current);
  const sop = sumPlan("本期S&OP", current);
  const lastSop = sumPlan("上期S&OP", current);
  const mds = sumPlan("MDS", current);
  const mps = sumPlan("主计划MPS", current);
  const proc = sumPlan("加工计划", current);
  const grossLast = sumPlan("毛需求", last);
  const netLast = sumPlan("净需求", last);
  const sopLast = sumPlan("本期S&OP", last);
  const mdsLast = sumPlan("MDS", last);
  const mpsLast = sumPlan("主计划MPS", last);
  const procLast = sumPlan("加工计划", last);
  return {
    gross, net, sop, lastSop, mds, mps, proc,
    grossLast, netLast, sopLast, mdsLast, mpsLast, procLast,
    sopMds: sop ? mds / sop : 0,
    mpsSop: sop ? mps / sop : 0,
    sopVersion: lastSop ? sop / lastSop : 0,
    netShare: gross ? net / gross : 0,
  };
});

const kpis = computed(() => {
  const m = metrics.value;
  return [
    { key: "gross", label: "物料毛需求", value: m.gross, last: m.grossLast, hint: "展望期合计", color: PLAN_COLORS["物料毛需求"] },
    { key: "net", label: "物料净需求", value: m.net, last: m.netLast, hint: `占毛需求 ${pct(m.net, m.gross)}`, color: PLAN_COLORS["物料净需求"] },
    { key: "sop", label: "本期 S&OP", value: m.sop, last: m.sopLast, hint: "主需求展望合计", color: PLAN_COLORS["本期S&OP"] },
    { key: "mds", label: "MDS", value: m.mds, last: m.mdsLast, hint: `对 S&OP ${pct(m.mds, m.sop)}`, color: PLAN_COLORS.MDS },
    { key: "mps", label: "主计划 MPS", value: m.mps, last: m.mpsLast, hint: `对 S&OP ${pct(m.mps, m.sop)}`, color: PLAN_COLORS.MPS },
    { key: "proc", label: "加工计划", value: m.proc, last: m.procLast, hint: "近周执行量", color: PLAN_COLORS["加工计划"] },
  ];
});

const chain = computed(() => {
  const m = metrics.value;
  const max = Math.max(m.lastSop, m.sop, m.mds, m.mps, m.proc, 1);
  return [
    { label: "上期 S&OP", value: m.lastSop, color: PLAN_COLORS["上期S&OP"], note: "上一版本主需求" },
    { label: "本期 S&OP", value: m.sop, color: PLAN_COLORS["本期S&OP"], note: `版本变化 ${deltaText(m.sop, m.lastSop)}` },
    { label: "MDS", value: m.mds, color: PLAN_COLORS.MDS, note: `对齐 S&OP ${pct(m.mds, m.sop)}` },
    { label: "MPS", value: m.mps, color: PLAN_COLORS.MPS, note: `相对 S&OP ${deltaText(m.mps, m.sop)}` },
    { label: "加工计划", value: m.proc, color: PLAN_COLORS["加工计划"], note: "仅覆盖近周" },
  ].map((item) => ({ ...item, width: `${Math.max(8, (item.value / max) * 100)}%` }));
});

const alerts = computed(() => {
  const m = metrics.value;
  const items: { level: "high" | "mid" | "ok"; title: string; text: string }[] = [];
  if (m.lastSop && Math.abs(m.sop - m.lastSop) / m.lastSop >= 0.2) {
    items.push({
      level: "high",
      title: "主需求版本跳变",
      text: `本期 S&OP ${numberTextRounded(m.sop)}，相对上期版本 ${numberTextRounded(m.lastSop)}，变化 ${deltaText(m.sop, m.lastSop)}。`,
    });
  }
  if (m.sop && Math.abs(m.mps - m.sop) / m.sop >= 0.15) {
    items.push({
      level: "high",
      title: "MPS 与 S&OP 偏离",
      text: `MPS ${numberTextRounded(m.mps)}，高出主需求 ${numberTextRounded(m.mps - m.sop)}，比值 ${pct(m.mps, m.sop)}。`,
    });
  }
  if (m.sop && Math.abs(m.mds - m.sop) / m.sop <= 0.02) {
    items.push({
      level: "ok",
      title: "MDS 与 S&OP 对齐",
      text: `MDS ${numberTextRounded(m.mds)}，与本期 S&OP 差额 ${numberTextRounded(m.mds - m.sop)}，对齐率 ${pct(m.mds, m.sop)}。`,
    });
  }
  if (m.grossLast) {
    items.push({
      level: Math.abs(m.net - m.netLast) / Math.max(m.netLast, 1) >= 0.2 ? "mid" : "ok",
      title: "物料需求滚动",
      text: `毛需求环比 ${deltaText(m.gross, m.grossLast)}，净需求环比 ${deltaText(m.net, m.netLast)}，净需求占毛需求 ${pct(m.net, m.gross)}。`,
    });
  }
  return items;
});

const topShare = computed(() => {
  const total = topRows.value.reduce((sum, row) => sum + row.bucket_qty, 0) || metrics.value.gross;
  return topRows.value.map((row) => ({
    ...row,
    share: total ? row.bucket_qty / total : 0,
  }));
});

function tickClock() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  clock.value = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  weekday.value = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"][now.getDay()];
}

function bindScreenResize() {
  resizeObs?.disconnect();
  resizeObs = new ResizeObserver(() => {
    Object.values(charts).forEach((chart) => chart?.resize());
  });
  const area = screenRoot.value?.closest(".work-area");
  if (area) resizeObs.observe(area);
  if (screenRoot.value) resizeObs.observe(screenRoot.value);
}

function axisStyle() {
  return {
    axisLabel: { color: "#8fb0d6", fontSize: 11 },
    axisLine: { lineStyle: { color: "rgba(0,229,255,.28)" } },
    splitLine: { lineStyle: { color: "rgba(80,140,200,.16)" } },
  };
}

function ensureChart(key: ChartKey, el?: HTMLElement) {
  if (!el) return undefined;
  if (!charts[key]) charts[key] = echarts.init(el);
  return charts[key];
}

function drawCharts() {
  const view = report.value;
  if (!view) return;
  const columns = view.periods;
  const current = period.value;
  const last = lastPeriod.value;
  const axis = axisStyle();

  const trend = ensureChart("trend", trendEl.value);
  trend?.setOption({
    color: TREND_ROWS.map((row) => PLAN_COLORS[row.type]),
    tooltip: { trigger: "axis", backgroundColor: "rgba(4,16,36,.92)", borderColor: "#00e5ff", textStyle: { color: "#e8f6ff" } },
    legend: { top: 0, textStyle: { color: "#c5ddf5", fontSize: 11 }, itemWidth: 12, itemHeight: 8 },
    grid: { left: 12, right: 16, top: 36, bottom: 8, containLabel: true },
    xAxis: { type: "category", data: columns, ...axis, axisLabel: { ...axis.axisLabel, rotate: 35, interval: 0 } },
    yAxis: { type: "value", ...axis, scale: true },
    series: TREND_ROWS.map((row) => ({
      name: row.type,
      type: "line",
      smooth: true,
      showSymbol: false,
      data: seriesOf(row.demand, current, columns),
      lineStyle: { width: row.type === "本期S&OP" || row.type === "MDS" ? 2.4 : 1.6 },
      areaStyle: row.type === "物料毛需求" ? { opacity: 0.12 } : undefined,
    })),
  }, true);

  const compare = ensureChart("compare", compareEl.value);
  compare?.setOption({
    color: ["#4da3ff", "#7aa7d9", "#ff6b8a", "#d48aa0"],
    tooltip: { trigger: "axis", backgroundColor: "rgba(4,16,36,.92)", borderColor: "#00e5ff", textStyle: { color: "#e8f6ff" } },
    legend: { top: 0, textStyle: { color: "#c5ddf5", fontSize: 11 } },
    grid: { left: 8, right: 12, top: 32, bottom: 4, containLabel: true },
    xAxis: { type: "category", data: columns, ...axis, axisLabel: { ...axis.axisLabel, rotate: 35, interval: 1 } },
    yAxis: { type: "value", ...axis },
    series: [
      { name: "毛需求本期", type: "line", smooth: true, showSymbol: false, data: seriesOf("毛需求", current, columns) },
      { name: "毛需求上期", type: "line", smooth: true, showSymbol: false, data: seriesOf("毛需求", last, columns), lineStyle: { type: "dashed" } },
      { name: "净需求本期", type: "line", smooth: true, showSymbol: false, data: seriesOf("净需求", current, columns) },
      { name: "净需求上期", type: "line", smooth: true, showSymbol: false, data: seriesOf("净需求", last, columns), lineStyle: { type: "dashed" } },
    ],
  }, true);

  const weeks = view.weeks;
  const align = ensureChart("align", alignEl.value);
  align?.setOption({
    color: [PLAN_COLORS["本期S&OP"], PLAN_COLORS.MDS, PLAN_COLORS.MPS, PLAN_COLORS["加工计划"]],
    tooltip: { trigger: "axis", backgroundColor: "rgba(4,16,36,.92)", borderColor: "#00e5ff", textStyle: { color: "#e8f6ff" } },
    legend: { top: 0, textStyle: { color: "#c5ddf5", fontSize: 11 } },
    grid: { left: 8, right: 8, top: 32, bottom: 4, containLabel: true },
    xAxis: { type: "category", data: weeks, ...axis, axisLabel: { ...axis.axisLabel, interval: 0 } },
    yAxis: { type: "value", ...axis },
    series: [
      { name: "本期S&OP", type: "bar", barMaxWidth: 10, data: seriesOf("本期S&OP", current, weeks) },
      { name: "MDS", type: "bar", barMaxWidth: 10, data: seriesOf("MDS", current, weeks) },
      { name: "MPS", type: "bar", barMaxWidth: 10, data: seriesOf("主计划MPS", current, weeks) },
      { name: "加工计划", type: "line", smooth: true, data: seriesOf("加工计划", current, weeks) },
    ],
  }, true);

  const top = ensureChart("top", topEl.value);
  const names = topShare.value.map((row) => row.material);
  top?.setOption({
    color: ["#00e5ff"],
    tooltip: { trigger: "axis", backgroundColor: "rgba(4,16,36,.92)", borderColor: "#00e5ff", textStyle: { color: "#e8f6ff" } },
    grid: { left: 8, right: 28, top: 8, bottom: 4, containLabel: true },
    xAxis: { type: "value", ...axis },
    yAxis: { type: "category", data: names.slice().reverse(), ...axis },
    series: [{
      type: "bar",
      barMaxWidth: 18,
      data: topShare.value.map((row) => row.bucket_qty).reverse(),
      itemStyle: {
        borderRadius: [0, 8, 8, 0],
        color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
          { offset: 0, color: "#0b6f8a" },
          { offset: 1, color: "#00e5ff" },
        ]),
      },
      label: { show: true, position: "right", color: "#d7f6ff", formatter: ({ value }: { value: number }) => numberTextRounded(value) },
    }],
  }, true);
  syncExpandChart();
}

function applyBox(el: HTMLElement, box: { left: number; top: number; width: number; height: number }) {
  el.style.left = `${box.left}px`;
  el.style.top = `${box.top}px`;
  el.style.width = `${box.width}px`;
  el.style.height = `${box.height}px`;
}

function centerBox() {
  const width = Math.min(window.innerWidth * 0.84, 1320);
  const height = Math.min(window.innerHeight * 0.78, 780);
  return {
    left: (window.innerWidth - width) / 2,
    top: (window.innerHeight - height) / 2,
    width,
    height,
  };
}

function detailCenterBox() {
  const width = Math.min(window.innerWidth * 0.9, 1400);
  const height = Math.min(window.innerHeight * 0.82, 820);
  return {
    left: (window.innerWidth - width) / 2,
    top: (window.innerHeight - height) / 2,
    width,
    height,
  };
}

function waitExpand(ms: number) {
  return new Promise<void>((resolve) => {
    window.clearTimeout(expandTimer);
    expandTimer = window.setTimeout(resolve, ms);
  });
}

function syncExpandChart() {
  if (!expandedKey.value || !expandChart) return;
  const source = charts[expandedKey.value];
  if (!source) return;
  expandChart.setOption(source.getOption(), true);
  expandChart.resize();
}

async function mountExpandChart() {
  await nextTick();
  if (!expandHost.value || !expandedKey.value) return;
  expandChart?.dispose();
  expandChart = echarts.init(expandHost.value);
  expandObs?.disconnect();
  expandObs = new ResizeObserver(() => expandChart?.resize());
  expandObs.observe(expandHost.value);
  syncExpandChart();
}

async function openExpand(key: ChartKey) {
  if (expandPhase.value === "opening" || expandPhase.value === "closing") return;
  if (detailOpen.value) await closeDetail();
  if (expandedKey.value === key) {
    await closeExpand();
    return;
  }
  if (expandedKey.value) await closeExpand();
  const panel = screenRoot.value?.querySelector(`[data-chart="${key}"]`) as HTMLElement | null;
  if (!panel) return;
  sourceRect = panel.getBoundingClientRect();
  expandedKey.value = key;
  expandPhase.value = "opening";
  await nextTick();
  const el = expandPanel.value;
  if (!el || !sourceRect) return;
  el.style.transition = "none";
  applyBox(el, sourceRect);
  el.getBoundingClientRect();
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.style.transition = reduce ? "none" : "left .38s cubic-bezier(.2,.8,.2,1), top .38s cubic-bezier(.2,.8,.2,1), width .38s cubic-bezier(.2,.8,.2,1), height .38s cubic-bezier(.2,.8,.2,1)";
  applyBox(el, centerBox());
  await mountExpandChart();
  await waitExpand(reduce ? 0 : 380);
  expandPhase.value = "open";
  expandChart?.resize();
}

async function closeExpand() {
  if (!expandedKey.value || expandPhase.value === "closing") return;
  expandPhase.value = "closing";
  const el = expandPanel.value;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (el && sourceRect) {
    el.style.transition = reduce ? "none" : "left .32s cubic-bezier(.2,.8,.2,1), top .32s cubic-bezier(.2,.8,.2,1), width .32s cubic-bezier(.2,.8,.2,1), height .32s cubic-bezier(.2,.8,.2,1)";
    applyBox(el, sourceRect);
    await waitExpand(reduce ? 0 : 320);
  }
  expandObs?.disconnect();
  expandChart?.dispose();
  expandChart = undefined;
  expandedKey.value = "";
  expandPhase.value = "idle";
  sourceRect = null;
}

async function resolveReportId() {
  if (reportId.value) return;
  const path = await findOperationsPath();
  const matched = path.match(/\/operations\/(\d+)/);
  reportId.value = matched ? Number(matched[1]) : 0;
  if (!reportId.value) throw new Error("未找到运营一致性报表");
}

async function resolveDatasets() {
  if (datasetIds.value.periods && datasetIds.value.buckets && datasetIds.value.top5 && datasetIds.value.details) return;
  await resolveReportId();
  const attached = await api.listReportDatasets(reportId.value);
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
  if (!period.value || !datasetIds.value.details || !report.value) return;
  const seq = ++detailSeq;
  detailLoading.value = true;
  detailRows.value = [];
  try {
    const paging = {
      planning_period_code: period.value,
      page: "1",
      page_size: "10",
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
    if (seq !== detailSeq) return;
    detailRows.value = built.rows;
    detailTotal.value = built.total;
  } catch {
    if (seq !== detailSeq) return;
    detailRows.value = [];
    detailTotal.value = 0;
  } finally {
    if (seq === detailSeq) detailLoading.value = false;
  }
}

async function load() {
  if (loading.value) return;
  loading.value = true;
  error.value = "";
  try {
    await resolveDatasets();
    const { rows } = await api.runDataset(datasetIds.value.periods);
    periods.value = (rows || []).map((row) => String(row.planning_period_code ?? "").trim()).filter(Boolean);
    if (!periods.value.includes(period.value)) period.value = periods.value[0] ?? "";
    lastPeriod.value = lastPeriodOf(period.value);
    if (!period.value) {
      report.value = undefined;
      return;
    }
    const [buckets, top5] = await Promise.all([
      api.runDataset(datasetIds.value.buckets, {}, {
        planning_period_code: period.value,
        last_planning_period_code: lastPeriod.value,
      }),
      api.runDataset(datasetIds.value.top5, {}, { planning_period_code: period.value }),
    ]);
    bucketRows.value = buckets.rows || [];
    topRows.value = (top5.rows || []).map((row) => ({
      material: String(row.material ?? "").trim(),
      bucket_qty: roundQty(row.bucket_qty),
    })).filter((row) => row.material);
    report.value = buildOperations(bucketRows.value, top5.rows || [], period.value, lastPeriod.value);
    if (detailOpen.value) await loadDetails();
    await nextTick();
    drawCharts();
    Object.values(charts).forEach((chart) => chart?.resize());
  } catch (e) {
    error.value = e instanceof Error ? e.message : "大屏数据加载失败";
  } finally {
    loading.value = false;
  }
}

function onPeriodChange() {
  load();
}

function onDetailTab(type: (typeof DETAIL_TABS)[number]["type"]) {
  if (detailTab.value === type) return;
  detailTab.value = type;
}

async function openDetail() {
  if (detailPhase.value === "opening" || detailPhase.value === "closing" || detailOpen.value) return;
  if (expandedKey.value) await closeExpand();
  const source = detailToggle.value?.getBoundingClientRect();
  if (!source) return;
  detailSourceRect = source;
  detailOpen.value = true;
  detailPhase.value = "opening";
  if (period.value) loadDetails();
  await nextTick();
  const el = detailExpandPanel.value;
  if (!el || !detailSourceRect) return;
  el.style.transition = "none";
  applyBox(el, detailSourceRect);
  el.getBoundingClientRect();
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.style.transition = reduce ? "none" : "left .38s cubic-bezier(.2,.8,.2,1), top .38s cubic-bezier(.2,.8,.2,1), width .38s cubic-bezier(.2,.8,.2,1), height .38s cubic-bezier(.2,.8,.2,1)";
  applyBox(el, detailCenterBox());
  await waitExpand(reduce ? 0 : 380);
  detailPhase.value = "open";
}

async function closeDetail() {
  if (!detailOpen.value || detailPhase.value === "closing") return;
  detailPhase.value = "closing";
  const el = detailExpandPanel.value;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (el && detailSourceRect) {
    el.style.transition = reduce ? "none" : "left .32s cubic-bezier(.2,.8,.2,1), top .32s cubic-bezier(.2,.8,.2,1), width .32s cubic-bezier(.2,.8,.2,1), height .32s cubic-bezier(.2,.8,.2,1)";
    applyBox(el, detailSourceRect);
    await waitExpand(reduce ? 0 : 320);
  }
  detailOpen.value = false;
  detailPhase.value = "idle";
  detailSourceRect = null;
}

watch(detailTab, () => {
  if (detailOpen.value && period.value) loadDetails();
});

onMounted(() => {
  tickClock();
  clockTimer = window.setInterval(tickClock, 1000);
  bindScreenResize();
  load();
});

onBeforeUnmount(() => {
  window.clearInterval(clockTimer);
  window.clearTimeout(expandTimer);
  resizeObs?.disconnect();
  expandObs?.disconnect();
  expandChart?.dispose();
  Object.values(charts).forEach((chart) => chart?.dispose());
});

</script>

<template>
  <div ref="screenRoot" class="screen-root">
    <div class="stage">
      <div class="scan"></div>
      <header class="head">
        <div class="brand">
          <span class="mark">LY</span>
          <div>
            <p>APS 运营指挥中心</p>
            <h1>运营一致性指挥大屏</h1>
          </div>
        </div>
        <div class="head-center">
          <span>主需求 · 主计划 · 物料需求 同屏对照</span>
        </div>
        <div class="head-right">
          <label>
            期次
            <select v-model="period" :disabled="loading" @change="onPeriodChange">
              <option v-for="item in periods" :key="item" :value="item">{{ item }}</option>
            </select>
          </label>
          <div class="meta">
            <b>{{ clock }}</b>
            <small>{{ weekday }} · 对照 {{ lastPeriod || "—" }}</small>
          </div>
          <button type="button" :disabled="loading" @click="load">{{ loading ? "刷新中" : "刷新" }}</button>
        </div>
      </header>

      <p v-if="error" class="banner">{{ error }}</p>

      <section class="kpis">
        <article v-for="item in kpis" :key="item.key" class="kpi" :style="{ '--tone': item.color }">
          <span>{{ item.label }}</span>
          <strong>{{ numberTextRounded(item.value) }}</strong>
          <small>
            {{ item.hint }}
            <em :class="deltaClass(item.value, item.last)">环比 {{ deltaText(item.value, item.last) }}</em>
          </small>
        </article>
      </section>

      <section class="main">
        <article class="panel chain-panel">
          <header><i></i><h2>计划链路一致性</h2></header>
          <ol>
            <li v-for="item in chain" :key="item.label">
              <div class="chain-label">
                <b>{{ item.label }}</b>
                <span>{{ numberTextRounded(item.value) }}</span>
              </div>
              <div class="bar"><i :style="{ width: item.width, background: item.color }"></i></div>
              <small>{{ item.note }}</small>
            </li>
          </ol>
          <div class="rates">
            <div><span>S&OP→MDS</span><b>{{ pct(metrics.mds, metrics.sop) }}</b></div>
            <div><span>S&OP→MPS</span><b>{{ pct(metrics.mps, metrics.sop) }}</b></div>
            <div><span>本期/上期版本</span><b>{{ pct(metrics.sop, metrics.lastSop) }}</b></div>
          </div>
        </article>

        <article class="panel trend-panel" data-chart="trend">
          <header>
            <i></i><h2>需求走势 · 本期全计划类型</h2>
            <button type="button" class="expand-btn" title="放大展示" aria-label="放大需求走势" @click="openExpand('trend')">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M20 15v5h-5"/></svg>
            </button>
          </header>
          <div ref="trendEl" class="chart trend-chart"></div>
        </article>

        <article class="panel alert-panel">
          <header><i></i><h2>一致性诊断</h2></header>
          <ul>
            <li v-for="item in alerts" :key="item.title" :class="item.level">
              <b>{{ item.title }}</b>
              <p>{{ item.text }}</p>
            </li>
          </ul>
        </article>
      </section>

      <section class="bottom">
        <article class="panel" data-chart="compare">
          <header>
            <i></i><h2>毛需求 / 净需求 · 本期对照上期</h2>
            <button type="button" class="expand-btn" title="放大展示" aria-label="放大毛需求净需求对照" @click="openExpand('compare')">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M20 15v5h-5"/></svg>
            </button>
          </header>
          <div ref="compareEl" class="chart"></div>
        </article>
        <article class="panel" data-chart="align">
          <header>
            <i></i><h2>近周对齐 · S&OP / MDS / MPS / 加工计划</h2>
            <button type="button" class="expand-btn" title="放大展示" aria-label="放大近周对齐" @click="openExpand('align')">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M20 15v5h-5"/></svg>
            </button>
          </header>
          <div ref="alignEl" class="chart"></div>
        </article>
        <article class="panel top-panel" data-chart="top">
          <header>
            <i></i><h2>毛需求构成 TOP</h2>
            <button type="button" class="expand-btn" title="放大展示" aria-label="放大毛需求构成" @click="openExpand('top')">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M20 15v5h-5"/></svg>
            </button>
          </header>
          <div ref="topEl" class="chart top-chart"></div>
          <ul class="top-share">
            <li v-for="item in topShare" :key="item.material">
              <span>{{ item.material }}</span>
              <b>{{ (item.share * 100).toFixed(1) }}%</b>
            </li>
          </ul>
        </article>
      </section>

      <button ref="detailToggle" type="button" class="panel detail-toggle" @click="openDetail">
        <i></i>
        <span>计划明细</span>
        <small>点击居中放大查看明细表</small>
      </button>
    </div>
    <div v-if="detailOpen" class="expand-mask" @click="closeDetail">
      <article ref="detailExpandPanel" class="expand-panel detail-panel" @click.stop>
        <header>
          <i></i>
          <h2>计划明细 · {{ detailTab }}</h2>
          <nav>
            <button
              v-for="item in DETAIL_TABS"
              :key="item.type"
              type="button"
              :class="{ active: detailTab === item.type }"
              @click="onDetailTab(item.type)"
            >{{ item.type }}</button>
          </nav>
          <small>共 {{ detailTotal }} 条</small>
          <button type="button" class="expand-btn" title="缩回原位" aria-label="缩回计划明细" @click="closeDetail">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9H4V4M15 9h5V4M9 15H4v5M20 15v5h-5"/></svg>
          </button>
        </header>
        <div class="detail-scroll">
          <table :class="{ 'sop-detail-table': sopDetail }">
            <thead>
              <tr>
                <th rowspan="2">物料</th>
                <th rowspan="2">供应单元</th>
                <th v-if="sopDetail" rowspan="2">维度</th>
                <th v-if="report?.weeks.length" :colspan="report.weeks.length">周次</th>
                <th v-if="report?.months.length" :colspan="report.months.length">月次</th>
              </tr>
              <tr><th v-for="item in report?.periods ?? []" :key="item">{{ item }}</th></tr>
            </thead>
            <tbody>
              <tr v-if="!detailRows.length"><td :colspan="detailColspan">{{ detailLoading ? "加载中…" : "暂无明细" }}</td></tr>
              <tr
                v-for="row in detailRows"
                :key="row.material + row.supply_unit_code + (row.dimension ?? '')"
                :class="{ 'sop-pair-row-last': sopDetail && row.pairTail }"
              >
                <td v-if="!sopDetail || row.pairLead" :rowspan="sopDetail && row.pairLead ? 2 : undefined" class="detail-pair-col">{{ row.material }}</td>
                <td v-if="!sopDetail || row.pairLead" :rowspan="sopDetail && row.pairLead ? 2 : undefined" class="detail-pair-col">{{ row.supply_unit_code }}</td>
                <td v-if="sopDetail" class="detail-dimension-col">{{ row.dimension }}</td>
                <td v-for="(value, i) in row.values" :key="i">{{ detailCellText(row, value) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </article>
    </div>
    <div v-if="expandedKey" class="expand-mask" @click="closeExpand">
      <article ref="expandPanel" class="expand-panel" @click.stop>
        <header>
          <i></i>
          <h2>{{ CHART_TITLES[expandedKey] }}</h2>
          <button type="button" class="expand-btn" title="缩回原位" aria-label="缩回原位" @click="closeExpand">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9H4V4M15 9h5V4M9 15H4v5M20 15v5h-5"/></svg>
          </button>
        </header>
        <div ref="expandHost" class="expand-chart"></div>
      </article>
    </div>
  </div>
</template>

<style scoped>
.screen-root {
  flex: 1;
  width: 100%;
  height: 100%;
  min-height: 0;
  min-width: 0;
  background:
    radial-gradient(circle at 50% -10%, rgba(0, 180, 255, 0.18), transparent 42%),
    #020814;
  overflow: hidden;
  color: #d7ecff;
  font-family: "Segoe UI", "Microsoft YaHei", sans-serif;
}
.stage {
  position: relative;
  display: grid;
  grid-template-rows: auto auto minmax(0, 1.25fr) minmax(0, 1fr) auto;
  gap: 8px;
  width: 100%;
  height: 100%;
  padding: 8px;
  box-sizing: border-box;
  background:
    linear-gradient(rgba(0, 229, 255, 0.035) 1px, transparent 1px),
    linear-gradient(90deg, rgba(0, 229, 255, 0.035) 1px, transparent 1px),
    radial-gradient(circle at 20% 0%, rgba(0, 140, 255, 0.16), transparent 36%),
    #04101f;
  background-size: 48px 48px, 48px 48px, auto, auto;
  overflow: hidden;
}
.scan {
  pointer-events: none;
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent, rgba(0, 229, 255, 0.05), transparent);
  animation: scan 7s linear infinite;
}
@keyframes scan {
  from { transform: translateY(-100%); }
  to { transform: translateY(100%); }
}
.head, .kpis, .main, .bottom, .detail-panel, .banner { position: relative; z-index: 1; }
.head {
  display: grid;
  grid-template-columns: 1.35fr 0.9fr 1.25fr;
  align-items: center;
  min-height: 0;
  padding: 0 8px 8px;
  border-bottom: 1px solid rgba(0, 229, 255, 0.28);
}
.brand { display: flex; gap: 12px; align-items: center; }
.mark {
  width: 46px; height: 46px; display: grid; place-items: center;
  border: 1px solid #00e5ff; color: #00e5ff; font-weight: 700;
  box-shadow: 0 0 18px rgba(0, 229, 255, 0.35);
}
.brand p { margin: 0; color: #7fb4d8; font-size: 12px; letter-spacing: 0.18em; }
.brand h1 { margin: 2px 0 0; font-size: clamp(18px, 1.5vw, 26px); letter-spacing: 0.06em; color: #f3fbff; text-shadow: 0 0 18px rgba(0, 229, 255, 0.35); white-space: nowrap; }
.head-center { text-align: center; color: #8fd4ea; letter-spacing: 0.16em; font-size: 14px; }
.head-right { display: flex; justify-content: flex-end; align-items: center; gap: 14px; }
.head-right label { display: flex; align-items: center; gap: 8px; color: #9ec4e0; font-size: 13px; }
select, button {
  background: rgba(4, 28, 52, 0.9);
  color: #e8f7ff;
  border: 1px solid rgba(0, 229, 255, 0.45);
  height: 34px;
  padding: 0 10px;
}
button { cursor: pointer; min-width: 72px; }
.meta { text-align: right; }
.meta b { display: block; font-variant-numeric: tabular-nums; color: #00e5ff; font-size: 18px; }
.meta small { color: #8fb0d6; }
.banner { margin: 10px 0 0; color: #ffb4b4; }
.kpis {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
  min-height: 0;
}
.kpi {
  position: relative;
  padding: 10px 14px 8px;
  overflow: hidden;
  background: linear-gradient(180deg, rgba(8, 36, 68, 0.92), rgba(4, 18, 38, 0.92));
  border: 1px solid rgba(0, 229, 255, 0.22);
  box-shadow: inset 0 0 24px rgba(0, 160, 255, 0.08);
}
.kpi::before, .panel::before, .kpi::after, .panel::after {
  content: "";
  position: absolute;
  width: 12px; height: 12px;
  border: 2px solid var(--tone, #00e5ff);
}
.kpi::before, .panel::before { left: -1px; top: -1px; border-right: 0; border-bottom: 0; }
.kpi::after, .panel::after { right: -1px; bottom: -1px; border-left: 0; border-top: 0; }
.kpi span { color: #9ec4e0; font-size: 13px; }
.kpi strong {
  display: block;
  margin: 4px 0 3px;
  font-size: clamp(18px, 1.4vw, 26px);
  line-height: 1;
  color: var(--tone);
  font-variant-numeric: tabular-nums;
  text-shadow: 0 0 16px color-mix(in srgb, var(--tone) 55%, transparent);
}
.kpi small { display: flex; justify-content: space-between; gap: 8px; color: #8fb0d6; font-size: 12px; white-space: nowrap; }
.kpi em { font-style: normal; }
.kpi em.up { color: #ffb020; }
.kpi em.down { color: #3dffb0; }
.main {
  display: grid;
  grid-template-columns: minmax(220px, 0.92fr) minmax(0, 1.7fr) minmax(220px, 0.92fr);
  gap: 8px;
  min-height: 0;
}
.bottom {
  display: grid;
  grid-template-columns: 1.15fr 1.2fr 0.85fr;
  gap: 8px;
  min-height: 0;
}
.panel {
  position: relative;
  min-width: 0;
  min-height: 0;
  height: 100%;
  padding: 8px 12px 8px;
  box-sizing: border-box;
  background: linear-gradient(180deg, rgba(7, 28, 54, 0.9), rgba(3, 14, 30, 0.92));
  border: 1px solid rgba(0, 229, 255, 0.2);
  overflow: hidden;
}
.panel header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.panel header h2 { flex: 1; min-width: 0; }
.expand-btn {
  margin-left: auto;
  min-width: 28px;
  width: 28px;
  height: 28px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #00e5ff;
  border: 1px solid rgba(0, 229, 255, 0.45);
  background: rgba(0, 229, 255, 0.08);
}
.expand-btn svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.expand-mask {
  position: fixed;
  inset: 0;
  z-index: 40;
  background: rgba(2, 8, 20, 0.62);
}
.expand-panel {
  position: fixed;
  display: flex;
  flex-direction: column;
  padding: 12px 14px 10px;
  box-sizing: border-box;
  background: linear-gradient(180deg, rgba(7, 28, 54, 0.98), rgba(3, 14, 30, 0.98));
  border: 1px solid rgba(0, 229, 255, 0.45);
  box-shadow: 0 0 28px rgba(0, 229, 255, 0.22);
  overflow: hidden;
}
.expand-panel header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.expand-panel header i {
  width: 8px; height: 8px; background: #00e5ff; box-shadow: 0 0 10px #00e5ff;
}
.expand-panel h2 { margin: 0; flex: 1; font-size: 16px; color: #eaf7ff; }
.expand-chart { flex: 1; min-height: 0; }
.panel header i {
  width: 8px; height: 8px; background: #00e5ff; box-shadow: 0 0 10px #00e5ff;
}
.panel h2 { margin: 0; font-size: 15px; font-weight: 600; color: #eaf7ff; }
.chart { height: calc(100% - 26px); }
.trend-panel, .chain-panel, .alert-panel { display: flex; flex-direction: column; }
.trend-chart { flex: 1; height: auto; min-height: 0; }
.chain-panel ol { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 7px; flex: 1; }
.chain-label { display: grid; grid-template-columns: 1fr auto; gap: 8px; font-size: 13px; }
.chain-label span { color: #00e5ff; font-variant-numeric: tabular-nums; }
.bar { height: 7px; margin: 4px 0 2px; background: rgba(255,255,255,.06); }
.bar i { display: block; height: 100%; box-shadow: 0 0 10px currentColor; }
.chain-panel small { color: #8fb0d6; font-size: 12px; }
.rates {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-top: 8px;
}
.rates div {
  padding: 8px;
  text-align: center;
  background: rgba(0, 229, 255, 0.06);
  border: 1px solid rgba(0, 229, 255, 0.16);
}
.rates span { display: block; color: #8fb0d6; font-size: 12px; }
.rates b { color: #00e5ff; font-size: 20px; }
.alert-panel ul { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 8px; overflow: auto; }
.alert-panel li { padding: 8px 10px 7px; border-left: 3px solid #00e5ff; background: rgba(0, 229, 255, 0.05); }
.alert-panel li.high { border-color: #ffb020; background: rgba(255, 176, 32, 0.08); }
.alert-panel li.mid { border-color: #4da3ff; }
.alert-panel li.ok { border-color: #3dffb0; }
.alert-panel b { display: block; margin-bottom: 4px; }
.alert-panel p { margin: 0; color: #c5ddf5; font-size: 13px; line-height: 1.45; }
.top-panel { display: grid; grid-template-rows: auto 1fr auto; }
.top-chart { min-height: 0; }
.top-share { list-style: none; margin: 0; padding: 0; display: flex; gap: 12px; }
.top-share li { flex: 1; display: flex; justify-content: space-between; color: #9ec4e0; font-size: 12px; }
.detail-toggle {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 40px;
  padding: 0 14px;
  text-align: left;
  cursor: pointer;
  border: 1px solid rgba(0, 229, 255, 0.22);
  background: linear-gradient(180deg, rgba(8, 36, 68, 0.92), rgba(4, 18, 38, 0.92));
  color: #d7ecff;
}
.detail-toggle span { font-size: 14px; font-weight: 600; color: #00e5ff; }
.detail-toggle small { margin-left: auto; color: #8fb0d6; font-size: 12px; }
.detail-panel { min-height: 0; }
.detail-scroll { flex: 1; min-height: 0; overflow: auto; }
.detail-panel table { width: max-content; min-width: 100%; border-collapse: separate; border-spacing: 0; font-size: 12px; }
.detail-panel.expand-panel header { flex-wrap: wrap; row-gap: 6px; }
.detail-panel.expand-panel h2 { flex: none; min-width: 148px; }
.detail-panel nav { display: flex; flex-wrap: wrap; gap: 6px; margin-left: auto; }
.detail-panel nav button { height: 26px; font-size: 12px; }
.detail-panel nav button.active { background: rgba(0, 229, 255, 0.18); color: #00e5ff; }
.detail-panel header small { margin-left: auto; color: #8fb0d6; }
.detail-panel th, .detail-panel td {
  padding: 4px 8px;
  text-align: right;
  border-bottom: 1px solid rgba(80, 140, 200, 0.18);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  background: #07182c;
  color: #d7ecff;
}
.detail-panel th {
  position: sticky;
  z-index: 2;
  height: 28px;
  background: #0b3358;
  color: #e8f7ff;
  font-weight: 600;
  text-align: center;
  border-bottom: 1px solid rgba(0, 229, 255, 0.28);
}
.detail-panel thead tr:first-child th { top: 0; }
.detail-panel thead tr:nth-child(2) th { top: 28px; }
.detail-panel table:not(.sop-detail-table) thead tr:first-child th:nth-child(-n+2),
.detail-panel table:not(.sop-detail-table) tbody td:nth-child(-n+2) { text-align: left; }
.detail-panel .sop-detail-table thead tr:first-child th:nth-child(-n+3),
.detail-panel .sop-detail-table .detail-pair-col,
.detail-panel .sop-detail-table .detail-dimension-col { text-align: center; vertical-align: middle; }
.detail-panel .sop-pair-row-last td { border-bottom-color: rgba(0, 229, 255, 0.28); }
</style>
