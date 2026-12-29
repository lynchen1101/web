<template>
  <PageSpin :show="loading" class="mpo-mrp-accuracy mpo-urgent" :class="{ embed, 'hub-light': hubLight }">
    <MpoBoardBack v-if="!embed" />
    <h1>急单数量</h1>
    <p class="hint">{{ statusHint }}</p>

    <MpoDateOrgQuery
      v-model:start-date="startDate"
      v-model:end-date="endDate"
      v-model:organization-code="orgCode"
      :org-choices="orgChoices"
      week-monday-end
      :disabled="loading"
      @search="() => loadRows()"
    />

    <section class="panel">
      <p v-if="headEmpty" class="meta">暂无数据</p>
      <div v-else class="head-panel-inner">
        <div class="topbar">
          <span class="lead-title">急单数量</span>
          <div class="center">
            <span class="value">{{ kpiDisplay ?? '—' }}</span>
          </div>
          <span class="meta">{{ metaText }}</span>
        </div>
      </div>
    </section>

    <section class="panel">
      <div class="chart-head">
        <div>
          <h2>急单数量趋势</h2>
          <p class="sub">按月统计急单条数（订单号+创建日期+计划员+组织去重），点击月份查看计划员明细</p>
        </div>
        <span v-if="totalRowsMeta" class="chart-meta">共 {{ totalRowsMeta }} 条</span>
      </div>
      <div
        ref="wrapChart"
        class="chart-wrap chart-wrap--bars"
        :class="{ 'is-skeleton': skeleton && !chartsHaveData, 'is-refresh': refreshing }"
      >
        <div v-if="chartError" class="mpo-chart-error">{{ chartError }}</div>
        <div v-show="!chartError" ref="chartEl" class="mpo-bars-chart mpo-urgent-bars" />
        <div class="chart-skel" aria-hidden="true">
          <div class="chart-skel-axis-y" />
          <div class="chart-skel-axis-x" />
          <div class="chart-skel-hbars">
            <div class="chart-skel-hbar" style="width: 22%; height: 55%" />
            <div class="chart-skel-hbar" style="width: 28%; height: 80%" />
            <div class="chart-skel-hbar" style="width: 34%; height: 45%" />
            <div class="chart-skel-hbar" style="width: 40%; height: 70%" />
          </div>
        </div>
      </div>
    </section>

    <section v-if="!headEmpty && !chartError" class="panel detail-panel">
      <div class="modes">
        <button
          v-for="name in monthTabs"
          :key="name"
          type="button"
          :class="{ on: selectedMonth === name }"
          @click="setMonth(name)"
        >
          {{ name }}
        </button>
      </div>
      <h2 class="detail-title">{{ selectedMonth }} · 计划员明细</h2>
      <div ref="detailScroll" class="detail-table-scroll chart-scroll">
        <table class="detail-table">
          <thead>
            <tr>
              <th>月份</th>
              <th>计划员</th>
              <th class="num">急单条数</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, idx) in filteredDetail" :key="row.month + row.name + idx">
              <td>{{ row.month }}</td>
              <td>{{ row.name }}</td>
              <td class="num">{{ row.count.toLocaleString('en-US') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </PageSpin>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { bindMpoTableWheelScroll } from '../mpoBarChartScroll'
import { useRoute } from 'vue-router'
import MpoBoardBack from '../components/MpoBoardBack.vue'
import PageSpin from '../../components/PageSpin.vue'
import MpoDateOrgQuery from '../components/MpoDateOrgQuery.vue'
import { useUrgent } from '../useUrgent'
import { useMpoBoardPage } from '../useMpoBoardPage'
import { useMpoEmbed } from '../useMpoEmbed'
import { useMpoHubLight } from '../useMpoHubLight'
import { useMpoHubRefresh } from '../useMpoHubRefresh'
import '../mpoBoardPage.css'

const route = useRoute()
const embed = useMpoEmbed()
const hubLight = useMpoHubLight()
const demoSeedOnly = computed(
  () => route.query.demo === '1' || route.query.demo === 'true' || route.query.demo_seed === '1',
)
useMpoBoardPage(embed)

const chartEl = ref<HTMLElement | null>(null)
const wrapChart = ref<HTMLElement | null>(null)
const detailScroll = ref<HTMLElement | null>(null)
let detailWheelCleanup: (() => void) | null = null

function bindDetailWheel() {
  detailWheelCleanup = bindMpoTableWheelScroll(detailScroll.value, detailWheelCleanup)
}

onMounted(() => bindDetailWheel())
watch(detailScroll, () => bindDetailWheel())
onBeforeUnmount(() => {
  detailWheelCleanup?.()
  detailWheelCleanup = null
})

const {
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
  loadRows,
  setMonth,
} = useUrgent({ chartEl, wrapEl: wrapChart, demoSeedOnly })

useMpoHubRefresh(() => loadRows())
</script>

<style src="../mrp-accuracy.css"></style>

<style scoped>
.chart-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
}

.chart-meta {
  font-size: 12px;
  color: #8c9ab5;
  white-space: nowrap;
  margin-top: 4px;
}

.mpo-urgent-bars {
  min-height: 280px;
}

.modes {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.modes button {
  height: 28px;
  padding: 0 10px;
  color: #e6ecf8;
  font-size: 12px;
  background: rgba(8, 14, 32, 0.45);
  border: 1px solid rgba(140, 154, 181, 0.35);
  border-radius: 4px;
  cursor: pointer;
}

.modes button.on {
  color: #fff;
  background: #2f6bff;
  border-color: #2f6bff;
}

.detail-title {
  margin: 12px 0 0;
  font-size: 14px;
  font-weight: 600;
}

.detail-table-scroll {
  margin-top: 8px;
  max-height: calc(37px + 10 * 36px);
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.detail-table {
  width: 100%;
  margin: 0;
  border-collapse: collapse;
  font-size: 13px;
}

.detail-table thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: rgba(11, 18, 38, 0.96);
}

.mpo-urgent.hub-light .detail-table thead th {
  background: rgba(255, 255, 255, 0.96);
}

.detail-table th,
.detail-table td {
  padding: 8px 10px;
  border-bottom: 1px solid rgba(140, 154, 181, 0.15);
  text-align: left;
}

.detail-table th {
  color: #8c9ab5;
  font-weight: 500;
}

.detail-table .num {
  text-align: right;
}

.detail-panel {
  display: flex;
  flex-direction: column;
  min-height: 200px;
}

.mpo-chart-error {
  margin: 0;
  padding: 40px 12px;
  text-align: center;
  color: #8c9ab5;
  font-size: 13px;
}
</style>