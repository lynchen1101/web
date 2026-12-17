<template>
  <div class="mpo-mrp-accuracy mpo-manual-rp" :class="{ embed, 'hub-light': hubLight }">
    <MpoBoardBack v-if="!embed" />
    <h1>手工RP统计</h1>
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
          <span class="lead-title">手工RP统计</span>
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
          <h2>手工PR申请统计</h2>
          <p class="sub">剔除已取消单据后，按需求日期（CTP 需求日）统计</p>
        </div>
      </div>
      <h2 class="month-chart-title">LV1 · 月度趋势</h2>
      <div
        ref="wrapChart"
        class="chart-wrap chart-wrap--bars"
        :class="{ 'is-skeleton': skeleton && !chartsHaveData, 'is-refresh': refreshing }"
      >
        <div v-if="chartError" class="mpo-chart-error">{{ chartError }}</div>
        <div v-show="!chartError" ref="chartEl" class="mpo-bars-chart mpo-manual-rp-bars" />
        <div class="chart-skel" aria-hidden="true">
          <div class="chart-skel-axis-y" />
          <div class="chart-skel-axis-x" />
          <div class="chart-skel-hbars">
            <div class="chart-skel-hbar" style="width: 28%; height: 55%" />
            <div class="chart-skel-hbar" style="width: 32%; height: 80%" />
            <div class="chart-skel-hbar" style="width: 36%; height: 40%" />
            <div class="chart-skel-hbar" style="width: 40%; height: 65%" />
          </div>
        </div>
        <div class="chart-veil" aria-hidden="true">
          <div class="chart-veil-ring" />
          <div class="chart-veil-text"><em>SYNC</em> · 更新图表</div>
        </div>
      </div>
    </section>

    <section class="panel">
      <h2>LV1 · 月度汇总</h2>
      <table class="manual-rp-table">
        <thead>
          <tr>
            <th>月份</th>
            <th>申请行数</th>
            <th>单据数</th>
            <th>需求数量</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="!tableRows.length">
            <td colspan="4">当前日期内无月份</td>
          </tr>
          <tr v-for="row in tableRows" :key="row.month">
            <td>{{ row.month }}</td>
            <td>{{ row.lines.toLocaleString('en-US') }}</td>
            <td>{{ row.docs.toLocaleString('en-US') }}</td>
            <td>{{ row.qty.toLocaleString('en-US') }}</td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import MpoBoardBack from '../mpo/components/MpoBoardBack.vue'
import MpoDateOrgQuery from '../mpo/components/MpoDateOrgQuery.vue'
import { useManualRp } from '../mpo/useManualRp'
import { useMpoBoardPage } from '../mpo/useMpoBoardPage'
import { useMpoEmbed } from '../mpo/useMpoEmbed'
import { useMpoHubLight } from '../mpo/useMpoHubLight'
import { useMpoHubRefresh } from '../mpo/useMpoHubRefresh'
import '../mpo/mpoBoardPage.css'

const route = useRoute()
const embed = useMpoEmbed()
const hubLight = useMpoHubLight()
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
  tableRows,
  chartError,
  loading,
  refreshing,
  skeleton,
  chartsHaveData,
  loadRows,
} = useManualRp({ chartEl, wrapEl: wrapChart })

useMpoHubRefresh(() => loadRows())
</script>

<style src="../mpo/mrp-accuracy.css"></style>

<style scoped>
.month-chart-title {
  margin: 12px 0 8px;
  font-size: 14px;
  font-weight: 600;
}

.mpo-manual-rp-bars {
  min-height: 320px;
}

.manual-rp-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.manual-rp-table th,
.manual-rp-table td {
  padding: 10px 8px;
  text-align: right;
  border-bottom: 1px solid rgba(140, 154, 181, 0.12);
}

.manual-rp-table th:first-child,
.manual-rp-table td:first-child {
  text-align: left;
}

.manual-rp-table th {
  color: #8c9ab5;
  font-weight: 500;
}

.mpo-chart-error {
  margin: 0;
  padding: 40px 12px;
  text-align: center;
  color: #8c9ab5;
  font-size: 13px;
}
</style>