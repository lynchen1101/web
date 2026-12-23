<script setup lang="ts">
import { onMounted, ref, shallowRef } from "vue";
import { useRoute } from "vue-router";
import { api } from "../api";
import { readOperations } from "../boards/operations";
import ReportChart from "../boards/ReportChart.vue";
import { numberText } from "../boards/assets";
import PageSpin from "../components/PageSpin.vue";

const id = Number(useRoute().params.id);
const periods = ref<string[]>([]);
const period = ref("");
const applied = ref("");
const loading = ref(false);
const error = ref("");
const report = shallowRef<ReturnType<typeof readOperations>>();
const rails: Record<string, string> = {
  主需求: "#7aa2ff",
  主计划: "#73c0de",
  加工计划: "#fac858",
  "物料计划-毛需求": "#fc8452",
  "物料计划-净需求": "#91cc75",
};

async function load(refresh = false) {
  if (loading.value) return;
  loading.value = true;
  error.value = "";
  try {
    if (refresh || !periods.value.length) {
      const [detail, options] = await Promise.all([
        api.getReport(id),
        api.reportPeriods(id).catch((): string[] => []),
      ]);
      const fallback =
        detail.template.params?.find((p) => p.name === "planning_period_code")
          ?.defaultValue || "W-20261207";
      periods.value = options.length ? options : [fallback];
      if (!periods.value.includes(period.value))
        period.value = options.includes(fallback) ? fallback : periods.value[0];
    }
    const result = await api.previewReport(id, {
      planning_period_code: period.value,
    });
    report.value = readOperations(result.template);
    applied.value = period.value;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "报表加载失败";
  } finally {
    loading.value = false;
  }
}
onMounted(() => load());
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
    <template v-else-if="report?.rows.length && report.periods.length">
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
      <div class="report-pair">
        <ReportChart
          v-for="chart in report.charts.slice(0, 2)"
          :key="chart.title"
          :chart="chart"
        />
      </div>
      <section class="report-box">
        <h3>
          明细表 <small>{{ applied }} · 共 {{ report.rows.length }} 行</small>
        </h3>
        <div class="report-scroll">
          <table>
            <thead>
              <tr>
                <th rowspan="2">项目号</th>
                <th rowspan="2">计划类型</th>
                <th rowspan="2">需求类型</th>
                <th
                  v-if="report.weeks.length"
                  :colspan="report.weeks.length"
                  class="week"
                >
                  周次
                </th>
                <th
                  v-if="report.months.length"
                  :colspan="report.months.length"
                  class="month"
                >
                  月次
                </th>
              </tr>
              <tr>
                <th v-for="key in report.periods" :key="key">{{ key }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(row, index) in report.rows"
                :key="index"
                :class="row.kind"
              >
                <td>
                  {{
                    row.project !== report.rows[index - 1]?.project
                      ? row.project
                      : ""
                  }}
                </td>
                <td
                  :style="{
                    borderLeft: `3px solid ${rails[row.type] || 'transparent'}`,
                  }"
                >
                  {{
                    row.type !== report.rows[index - 1]?.type ||
                    row.project !== report.rows[index - 1]?.project
                      ? row.type
                      : ""
                  }}
                </td>
                <td>{{ row.object }}</td>
                <td v-for="(cell, i) in row.cells" :key="i" class="numeric">
                  <i
                    :class="i < report.weeks.length ? 'week' : 'month'"
                    :style="{
                      width:
                        Math.min(
                          100,
                          (Math.abs(row.values[i]) / report.maxes[i]) * 100,
                        ) + '%',
                    }"
                  ></i>
                  <span>{{
                    cell && Number.isFinite(Number(cell.replace(/,/g, "")))
                      ? numberText(row.values[i])
                      : cell
                  }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <div class="report-pair">
        <ReportChart
          v-for="chart in report.charts.slice(2, 4)"
          :key="chart.title"
          :chart="chart"
        />
      </div>
      <ReportChart
        v-for="chart in report.charts.slice(4)"
        :key="chart.title"
        :chart="chart"
      />
    </template>
    <p v-else-if="!loading" class="report-box">当前期次没有可展示的明细。</p>
  </PageSpin>
</template>

<style scoped>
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
.numeric {
  position: relative;
  text-align: right;
}
.numeric i {
  position: absolute;
  inset: 0 auto 0 0;
  background: currentColor;
  opacity: 0.14;
}
.numeric span {
  position: relative;
}
.week {
  color: #3976ee;
}
.month {
  color: #c98a16;
}
.prior {
  color: #8794a8;
}
.total,
.subtotal {
  font-weight: 700;
}
.total td,
.subtotal td {
  background: #f2f6ff;
}
@media (min-width: 800px) {
  .report-scroll :is(thead tr:first-child, tbody tr) > :nth-child(-n + 3) {
    position: sticky;
    z-index: 1;
    text-align: left;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .report-scroll :is(thead tr:first-child, tbody tr) > :first-child {
    left: 0;
    width: 84px;
  }
  .report-scroll :is(thead tr:first-child, tbody tr) > :nth-child(2) {
    left: 84px;
    width: 148px;
  }
  .report-scroll :is(thead tr:first-child, tbody tr) > :nth-child(3) {
    left: 232px;
    width: 190px;
    border-right: 1px solid #e3e9f2;
  }
  .report-scroll thead tr:first-child th:nth-child(-n + 3) {
    z-index: 4;
  }
}
</style>
