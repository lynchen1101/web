<template>
  <div class="mpo-mrp-accuracy mpo-urgent" :class="{ embed, 'hub-light': hubLight }">
    <MpoBoardBack v-if="!embed" />
    <h1>急单数量</h1>
    <p class="hint">{{ statusHint }}</p>

    <MpoDateOrgQuery
      v-model:start-date="startDate"
      v-model:end-date="endDate"
      v-model:organization-code="orgCode"
      :org-choices="orgChoices"
      :disabled="loading"
      @search="() => loadRows()"
    />

    <section class="panel">
      <p v-if="headEmpty" class="meta">暂无数据</p>
      <div v-else class="head-panel-inner">
        <div class="topbar">
          <span class="lead-title">急单数量</span>
          <div class="center">
            <span class="status">正常</span>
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
          <p class="sub">按月统计加料单据条数，点击月份查看计划员明细</p>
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
        <div class="chart-veil" aria-hidden="true">
          <div class="chart-veil-ring" />
          <div class="chart-veil-text"><em>SYNC</em> · 更新图表</div>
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
      <table class="detail-table">
        <thead>
          <tr>
            <th>月份</th>
            <th>计划员</th>
            <th class="num">加料单据条数</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, idx) in pagedDetail" :key="row.month + row.name + idx">
            <td>{{ row.month }}</td>
            <td>{{ row.name }}</td>
            <td class="num">{{ row.count.toLocaleString('en-US') }}</td>
          </tr>
        </tbody>
      </table>
      <div class="pager">
        <span>共 {{ filteredDetail.length }} 条</span>
        <button type="button" :disabled="page <= 1" @click="prevPage">上一页</button>
        <span>第 {{ Math.min(page, totalPages) }} / {{ totalPages }} 页</span>
        <button type="button" :disabled="page >= totalPages" @click="nextPage">下一页</button>
        <select :value="pageSize" aria-label="每页条数" @change="onPageSizeChange(Number(($event.target as HTMLSelectElement).value))">
          <option v-for="size in URGENT_PAGE_SIZES" :key="size" :value="size">{{ size }}条/页</option>
        </select>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import MpoBoardBack from '../mpo/components/MpoBoardBack.vue'
import MpoDateOrgQuery from '../mpo/components/MpoDateOrgQuery.vue'
import { URGENT_PAGE_SIZES, useUrgent } from '../mpo/useUrgent'
import { useMpoBoardPage } from '../mpo/useMpoBoardPage'
import { useMpoEmbed } from '../mpo/useMpoEmbed'
import { useMpoHubLight } from '../mpo/useMpoHubLight'
import { useMpoHubRefresh } from '../mpo/useMpoHubRefresh'
import '../mpo/mpoBoardPage.css'

const route = useRoute()
const embed = useMpoEmbed()
const hubLight = useMpoHubLight()
const demoSeedOnly = computed(
  () => route.query.demo === '1' || route.query.demo === 'true' || route.query.demo_seed === '1',
)
useMpoBoardPage(embed)

const chartEl = ref<HTMLElement | null>(null)
const wrapChart = ref<HTMLElement | null>(null)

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
  pagedDetail,
  totalPages,
  page,
  pageSize,
  loadRows,
  setMonth,
  prevPage,
  nextPage,
  onPageSizeChange,
} = useUrgent({ chartEl, wrapEl: wrapChart, demoSeedOnly })

useMpoHubRefresh(() => loadRows())
</script>

<style src="../mpo/mrp-accuracy.css"></style>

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

.detail-table {
  width: 100%;
  margin-top: 8px;
  border-collapse: collapse;
  font-size: 13px;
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

.pager {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 8px;
  margin-top: auto;
  padding-top: 12px;
  width: 100%;
  font-size: 12px;
  color: #8c9ab5;
}

.pager button,
.pager select {
  height: 28px;
  padding: 0 10px;
  color: #e6ecf8;
  font-size: 12px;
  background: rgba(8, 14, 32, 0.45);
  border: 1px solid rgba(140, 154, 181, 0.35);
  border-radius: 4px;
  cursor: pointer;
}

.pager button:disabled {
  opacity: 0.35;
  cursor: default;
}

.mpo-chart-error {
  margin: 0;
  padding: 40px 12px;
  text-align: center;
  color: #8c9ab5;
  font-size: 13px;
}
</style>