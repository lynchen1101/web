<template>
  <PageSpin :show="loading" class="mpo-mrp-accuracy mpo-manual-rp" :class="{ embed, 'hub-light': hubLight }">
    <MpoBoardBack v-if="!embed" />
    <h1>手工PR统计</h1>
    <p class="hint">{{ statusHint }}</p>

    <section class="panel">
      <div class="filters">
        <label>
          期次
          <select v-model="periodCode" class="sel" :disabled="loading" @change="onPeriodChange">
            <option v-if="!periodOptions.length" value="">无期次</option>
            <option v-for="p in periodOptions" :key="p.code" :value="p.code">{{ p.code }}</option>
          </select>
        </label>
        <label>
          开始日期
          <div class="box">{{ displayStartEnd().start }}</div>
        </label>
        <label>
          结束日期
          <div class="box">{{ displayStartEnd().end }}</div>
        </label>
        <label>
          组织
          <select v-model="orgCode" class="sel" :disabled="loading" @change="() => loadRows()">
            <option value="">全部组织</option>
            <option v-for="code in orgChoices" :key="code" :value="code">{{ code }}</option>
          </select>
        </label>
        <button type="button" class="btn-refresh" :disabled="loading" @click="() => loadRows({ refreshOrgChoices: true })">
          查询
        </button>
      </div>
    </section>

    <section class="panel">
      <p v-if="headEmpty" class="meta">暂无数据</p>
      <div v-else class="head-panel-inner">
        <div class="topbar">
          <span class="lead-title">手工PR统计</span>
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
          <h2>手工PR申请统计</h2>
          <p class="sub">按需求日期（CTP 需求日）统计</p>
        </div>
      </div>
      <h2 class="month-chart-title">LV1 · 日度趋势</h2>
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
  </PageSpin>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import MpoBoardBack from '../components/MpoBoardBack.vue'
import PageSpin from '../../components/PageSpin.vue'
import { useManualRp } from '../useManualRp'
import { useMpoBoardPage } from '../useMpoBoardPage'
import { useMpoEmbed } from '../useMpoEmbed'
import { useMpoHubLight } from '../useMpoHubLight'
import { useMpoHubRefresh } from '../useMpoHubRefresh'
import '../mpoBoardPage.css'

const route = useRoute()
const embed = useMpoEmbed()
const hubLight = useMpoHubLight()
useMpoBoardPage(embed)

const chartEl = ref<HTMLElement | null>(null)
const wrapChart = ref<HTMLElement | null>(null)

const {
  periodCode,
  periodOptions,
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
  displayStartEnd,
  loadRows,
  onPeriodChange,
} = useManualRp({ chartEl, wrapEl: wrapChart })

useMpoHubRefresh(() => loadRows())
</script>

<style src="../mrp-accuracy.css"></style>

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