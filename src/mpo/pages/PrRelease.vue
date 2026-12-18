<template>
  <PageSpin :show="loading" class="mpo-mrp-accuracy mpo-pr-page" :class="{ embed, 'hub-light': hubLight }">
    <MpoBoardBack v-if="!embed" />
    <h1>PR直接释放率</h1>
    <p class="hint">{{ statusHint }}</p>
    <MpoDateOrgQuery
      v-model:start-date="startDate"
      v-model:end-date="endDate"
      v-model:organization-code="organizationCode"
      :org-choices="orgChoices"
      :disabled="loading"
      @search="loadBoard"
    />

    <section class="panel">
      <p v-if="empty" class="meta">当前日期区间与组织下无 PR 释放率数据</p>
      <div v-else class="head-panel-inner">
        <div class="topbar">
          <span class="lead-title">PR直接释放率</span>
          <div class="center">
            <span class="status">正常</span>
            <span class="value">{{ kpi }}</span>
          </div>
          <span class="meta">{{ meta }}</span>
        </div>
        <div v-if="tops.length" class="top-block">
          <div class="top-label">{{ topLabel }}</div>
          <div class="top-stack">
            <span v-for="(item, index) in tops" :key="item.name"><em>{{ index + 1 }}</em> {{ item.name }} <b>{{ formatTop(item.value) }}</b></span>
          </div>
        </div>
      </div>
    </section>

    <section class="panel">
      <div class="chart-head">
        <div>
          <h2>{{ periodTitle }}</h2>
          <p class="sub">{{ periodSub }}</p>
        </div>
      </div>
      <ul class="rules">
        <li v-for="line in rules" :key="line">{{ line }}</li>
      </ul>
      <div class="chart-wrap chart-wrap--trend" :class="{ 'is-skeleton': skeleton && !chartsHaveData, 'is-refresh': refreshing }">
        <div v-if="chartError" class="mpo-chart-error">{{ chartError }}</div>
        <div v-show="!chartError" ref="periodEl" class="mpo-trend-chart" />
      </div>
    </section>

    <section class="panel">
      <div class="chart-head">
        <div>
          <h2>{{ barTitle }}</h2>
          <p class="sub">{{ barMeta }}</p>
        </div>
      </div>
      <div class="chart-wrap chart-wrap--bars" :class="{ 'is-skeleton': skeleton && !chartsHaveData, 'is-refresh': refreshing }">
        <div ref="barScroll" class="chart-scroll">
          <div ref="barEl" class="mpo-bars-chart" />
        </div>
      </div>
    </section>

    <section class="panel">
      <div class="chart-head">
        <div>
          <h2>{{ plannerTitle }}</h2>
          <p class="sub">{{ plannerMeta }}</p>
        </div>
      </div>
      <div class="chart-wrap chart-wrap--trend" :class="{ 'is-skeleton': skeleton && !chartsHaveData, 'is-refresh': refreshing }">
        <div ref="plannerEl" class="mpo-trend-chart" />
      </div>
    </section>
  </PageSpin>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import MpoBoardBack from '../components/MpoBoardBack.vue'
import MpoDateOrgQuery from '../components/MpoDateOrgQuery.vue'
import PageSpin from '../../components/PageSpin.vue'
import { useMpoBoardPage } from '../useMpoBoardPage'
import { useMpoEmbed } from '../useMpoEmbed'
import { useMpoHubLight } from '../useMpoHubLight'
import { useMpoHubRefresh } from '../useMpoHubRefresh'
import { usePrRelease } from '../usePrRelease'
import '../mpoBoardPage.css'

const embed = useMpoEmbed()
const hubLight = useMpoHubLight()
useMpoBoardPage(embed)

const periodEl = ref<HTMLElement | null>(null)
const barEl = ref<HTMLElement | null>(null)
const plannerEl = ref<HTMLElement | null>(null)
const barScroll = ref<HTMLElement | null>(null)

const board = usePrRelease({ periodEl, barEl, plannerEl, barScroll })
const {
  startDate,
  endDate,
  organizationCode,
  orgChoices,
  statusHint,
  empty,
  kpi,
  meta,
  topLabel,
  tops,
  rules,
  periodTitle,
  periodSub,
  barTitle,
  barMeta,
  plannerTitle,
  plannerMeta,
  chartError,
  loading,
  refreshing,
  skeleton,
  chartsHaveData,
  loadBoard,
} = board

useMpoHubRefresh(() => loadBoard())

function formatTop(value: number | null) {
  if (value == null || Number.isNaN(value)) return '—'
  return Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'
}
</script>

<style src="../mrp-accuracy.css"></style>

<style scoped>
.rules {
  margin: 0 0 12px;
  padding-left: 18px;
  color: #8c9ab5;
  font-size: 12px;
  line-height: 1.7;
}
.chart-scroll {
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: #b8c4d9 #f1f5f9;
}
.chart-scroll::-webkit-scrollbar { width: 8px; height: 8px; }
.chart-scroll::-webkit-scrollbar-track { background: #f1f5f9; }
.chart-scroll::-webkit-scrollbar-thumb { background: #b8c4d9; border-radius: 8px; }
.mpo-chart-error {
  margin: 0;
  padding: 40px 12px;
  text-align: center;
  color: #8c9ab5;
  font-size: 13px;
}
</style>
