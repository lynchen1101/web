<template>
  <PageSpin :show="loading" class="mpo-mrp-accuracy mpo-pr-page" :class="{ embed, 'hub-light': hubLight }">
    <MpoBoardBack v-if="!embed" />
    <h1>叫料计划直接释放率</h1>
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
      <p v-if="empty" class="meta">当前日期区间与组织下无叫料释放率数据</p>
      <div v-else class="head-panel-inner" :class="{ 'is-mode-loading': modeLoading }">
        <div class="topbar">
          <span class="lead-title">叫料计划直接释放率</span>
          <div class="center">
            <span class="value">{{ kpi }}</span>
          </div>
          <span class="meta">{{ meta }}</span>
        </div>
      </div>
    </section>

    <section class="panel">
      <div class="chart-head">
        <div>
          <h2>叫料计划直接释放率</h2>
          <p class="sub">料号级：该叫料期次下所有分桶原始需求量 = 调整后需求量 → 直接释放</p>
        </div>
        <div class="dims dims-inline">
          <button
            v-for="item in modeButtons"
            :key="item.mode"
            type="button"
            :class="{ on: mode === item.mode }"
            :disabled="loading || modeLoading"
            @click="setMode(item.mode)"
          >
            {{ item.label }}
          </button>
          <select
            v-model="periodCode"
            class="sel period-sel-inline"
            aria-label="叫料期次"
            :disabled="loading || modeLoading"
            @change="onPeriodChange"
          >
            <option v-if="!periodOptions.length" value="">无期次</option>
            <option v-for="code in periodOptions" :key="code" :value="code">{{ code }}</option>
          </select>
        </div>
      </div>
      <ul class="rules">
        <li v-for="line in rules" :key="line">{{ line }}</li>
      </ul>
      <div
        class="chart-wrap chart-wrap--trend"
        :class="{
          'is-skeleton': skeleton && !chartsHaveData,
          'is-refresh': refreshing || modeLoading,
        }"
      >
        <div v-if="chartError" class="mpo-chart-error">{{ chartError }}</div>
        <div v-show="!chartError" ref="trendEl" class="mpo-trend-chart" />
        <div class="chart-skel" aria-hidden="true">
          <div class="chart-skel-axis-y" />
          <div class="chart-skel-axis-x" />
          <div class="chart-skel-tick" style="left: 14px; top: 52px; width: 28px" />
          <div class="chart-skel-tick" style="left: 14px; top: 112px; width: 22px" />
          <div class="chart-skel-tick" style="left: 14px; top: 172px; width: 26px" />
          <div class="chart-skel-tick" style="left: 14px; top: 232px; width: 20px" />
          <div class="chart-skel-line">
            <svg viewBox="0 0 400 240" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id="mrpSkelGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="rgba(47,107,255,0.25)" />
                  <stop offset="100%" stop-color="rgba(47,107,255,0)" />
                </linearGradient>
              </defs>
              <path class="fill" d="M0,200 L40,160 L90,175 L140,120 L190,130 L240,80 L290,95 L340,60 L400,72 L400,240 L0,240 Z" />
              <path class="stroke" d="M0,200 L40,160 L90,175 L140,120 L190,130 L240,80 L290,95 L340,60 L400,72" />
            </svg>
          </div>
        </div>
        <div class="chart-veil" role="status" aria-live="polite" :aria-label="`正在加载 ${modeLoadLabel} 数据`">
          <div class="chart-veil-ring" />
          <div class="chart-veil-text">
            <em>LOAD</em> · 正在加载 {{ modeLoadLabel || '模式' }} 数据
          </div>
        </div>
      </div>
    </section>
  </PageSpin>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import MpoBoardBack from '../components/MpoBoardBack.vue'
import MpoDateOrgQuery from '../components/MpoDateOrgQuery.vue'
import PageSpin from '../../components/PageSpin.vue'
import { useCallRelease } from '../useCallRelease'
import { useMpoBoardPage } from '../useMpoBoardPage'
import { useMpoEmbed } from '../useMpoEmbed'
import { useMpoHubLight } from '../useMpoHubLight'
import { useMpoHubRefresh } from '../useMpoHubRefresh'
import '../mpoBoardPage.css'

const embed = useMpoEmbed()
const hubLight = useMpoHubLight()
useMpoBoardPage(embed)

const trendEl = ref<HTMLElement | null>(null)
const board = useCallRelease({ trendEl })
const {
  startDate,
  endDate,
  organizationCode,
  orgChoices,
  mode,
  modeButtons,
  periodCode,
  periodOptions,
  statusHint,
  empty,
  kpi,
  meta,
  rules,
  chartError,
  loading,
  refreshing,
  skeleton,
  chartsHaveData,
  modeLoading,
  modeLoadLabel,
  loadBoard,
  setMode,
  onPeriodChange,
} = board

useMpoHubRefresh(() => loadBoard())
</script>

<style src="../mrp-accuracy.css"></style>

<style scoped>
.dims-inline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.period-sel-inline {
  width: 140px;
  min-width: 96px;
  height: 28px;
  margin: 0;
}
.dims-inline button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.rules {
  margin: 0 0 12px;
  padding-left: 18px;
  color: #8c9ab5;
  font-size: 12px;
  line-height: 1.7;
}
.mpo-chart-error {
  margin: 0;
  padding: 40px 12px;
  text-align: center;
  color: #8c9ab5;
  font-size: 13px;
}
</style>
