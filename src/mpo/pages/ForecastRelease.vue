<template>
  <PageSpin :show="loading" class="mpo-mrp-accuracy" :class="{ embed, 'hub-light': hubLight }">
    <MpoBoardBack v-if="!embed" />
    <h1>物料预测直接释放率</h1>
    <p class="hint">{{ statusHint }}</p>

    <section class="panel">
      <div class="filters">
        <label>
          开始日期
          <span class="date-field">
            <input id="mpo-fc-start" v-model="startDate" type="date" />
            <button type="button" class="date-picker-btn" aria-label="选择日期" title="选择日期" @click="openPicker('mpo-fc-start')" />
          </span>
        </label>
        <label>
          结束日期
          <span class="date-field">
            <input id="mpo-fc-end" v-model="endDate" type="date" />
            <button type="button" class="date-picker-btn" aria-label="选择日期" title="选择日期" @click="openPicker('mpo-fc-end')" />
          </span>
        </label>
        <label>
          组织
          <select v-model="orgCode" class="sel" @change="() => loadRows()">
            <option value="">全部组织</option>
            <option v-for="o in orgChoices" :key="o" :value="o">{{ o }}</option>
          </select>
        </label>
        <button type="button" class="btn-refresh" :disabled="loading" @click="() => loadRows()">查询</button>
      </div>
    </section>

    <section class="panel">
      <p v-if="headEmpty" class="meta">暂无数据</p>
      <div v-else class="head-panel-inner">
        <div class="topbar">
          <span class="lead-title">物料预测直接释放率</span>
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
          <h2>物料预测直接释放率</h2>
          <p class="sub">料号级：所有月份组织数量 = 调整后数量 → 直接释放</p>
        </div>
        <div class="dims dims-inline">
          <button
            v-for="item in modeButtons"
            :key="item.mode"
            type="button"
            :class="{ on: mode === item.mode }"
            @click="setMode(item.mode)"
          >
            {{ item.label }}
          </button>
          <select v-model="periodCode" class="sel period-sel-inline" aria-label="期次" @change="onPeriodChange">
            <option v-if="!periodOptions.length" value="">无期次</option>
            <option v-for="code in periodOptions" :key="code" :value="code">{{ code }}</option>
          </select>
        </div>
      </div>
      <p class="sub rules-line">LV1·各期次直接释放率 · {{ periodCountLabel }}</p>
      <ul class="rules">
        <li v-for="line in FORECAST_RULES" :key="line">{{ line }}</li>
      </ul>
      <div
        ref="wrapTrend"
        class="chart-wrap chart-wrap--trend"
        :class="{ 'is-skeleton': skeleton && !chartsHaveData, 'is-refresh': refreshing }"
      >
        <div v-if="chartError" class="mpo-chart-error">{{ chartError }}</div>
        <div v-show="!chartError" ref="trendEl" class="mpo-trend-chart" />
        <div class="chart-skel" aria-hidden="true">
          <div class="chart-skel-axis-y" />
          <div class="chart-skel-axis-x" />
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
      </div>
    </section>

    <section class="panel">
      <div class="chart-head">
        <div>
          <h2>{{ barTitle }}</h2>
          <p class="sub">{{ barSub }}</p>
        </div>
      </div>
      <div
        ref="wrapBars"
        class="chart-wrap chart-wrap--bars"
        :class="{ 'is-skeleton': skeleton && !chartsHaveData, 'is-refresh': refreshing }"
      >
        <div ref="barScroll" class="chart-scroll">
          <div v-show="!chartError" ref="barsEl" class="mpo-bars-chart" />
        </div>
        <div class="chart-skel" aria-hidden="true">
          <div class="chart-skel-hbars">
            <div class="chart-skel-hbar" style="width: 78%" />
            <div class="chart-skel-hbar" style="width: 62%" />
            <div class="chart-skel-hbar" style="width: 88%" />
            <div class="chart-skel-hbar" style="width: 55%" />
          </div>
        </div>
      </div>
    </section>
  </PageSpin>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import MpoBoardBack from '../components/MpoBoardBack.vue'
import PageSpin from '../../components/PageSpin.vue'
import { FORECAST_RULES, type ForecastMode } from '../forecastReleaseAdapter'
import { useForecastRelease } from '../useForecastRelease'
import { useMpoBoardPage } from '../useMpoBoardPage'
import { useMpoEmbed } from '../useMpoEmbed'
import { useMpoHubLight } from '../useMpoHubLight'
import { useMpoHubRefresh } from '../useMpoHubRefresh'
import '../mpoBoardPage.css'

const route = useRoute()
const embed = useMpoEmbed()
const hubLight = useMpoHubLight()
useMpoBoardPage(embed)

const trendEl = ref<HTMLElement | null>(null)
const barsEl = ref<HTMLElement | null>(null)
const barScroll = ref<HTMLElement | null>(null)
const wrapTrend = ref<HTMLElement | null>(null)
const wrapBars = ref<HTMLElement | null>(null)

const modeButtons: Array<{ mode: ForecastMode; label: string }> = [
  { mode: 'LV2', label: 'LV2 计划员' },
  { mode: 'LV3', label: 'LV3 组织品类' },
]

const {
  startDate,
  endDate,
  orgCode,
  orgChoices,
  periodCode,
  periodOptions,
  mode,
  statusHint,
  headEmpty,
  kpiDisplay,
  metaText,
  barTitle,
  barSub,
  periodCountLabel,
  chartError,
  loading,
  refreshing,
  skeleton,
  chartsHaveData,
  loadRows,
  onPeriodChange,
  setMode,
} = useForecastRelease({ trendEl, barsEl, barScroll, wrapTrend, wrapBars })

useMpoHubRefresh(() => loadRows())

function openPicker(id: string) {
  const input = document.getElementById(id) as HTMLInputElement | null
  if (!input) return
  if (typeof input.showPicker === 'function') input.showPicker()
  else input.focus()
}
</script>

<style src="../mrp-accuracy.css"></style>

<style scoped>
.dims-inline {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 8px;
  max-width: 100%;
}

.period-sel-inline {
  flex: 0 1 128px;
  width: 128px;
  min-width: 96px;
  max-width: 140px;
  height: 28px;
  margin: 0;
}

.rules-line {
  margin: 0 0 8px;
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

.chart-wrap--bar-scroll {
  overflow: hidden;
}

.chart-scroll {
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  contain: paint;
  scrollbar-width: thin;
  scrollbar-color: rgba(140, 154, 181, 0.55) rgba(8, 14, 32, 0.35);
}

.chart-scroll .mpo-bars-chart {
  min-height: 0;
}

.chart-scroll::-webkit-scrollbar {
  width: 8px;
}

.chart-scroll::-webkit-scrollbar-track {
  background: rgba(8, 14, 32, 0.35);
  border-radius: 4px;
}

.chart-scroll::-webkit-scrollbar-thumb {
  background: rgba(140, 154, 181, 0.45);
  border-radius: 4px;
}
</style>
