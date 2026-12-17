<template>
  <div class="mpo-mrp-accuracy" :class="{ embed, 'hub-light': hubLight }">
    <MpoBoardBack v-if="!embed" />
    <h1>物料计划波动率</h1>
    <p class="hint">{{ statusHint }}</p>

    <section class="panel">
      <div class="filters">
        <label>
          开始日期
          <span class="date-field">
            <input id="mpo-wave-start" v-model="startDate" type="date" />
            <button type="button" class="date-picker-btn" aria-label="选择日期" title="选择日期" @click="openPicker('mpo-wave-start')" />
          </span>
        </label>
        <label>
          结束日期
          <span class="date-field">
            <input id="mpo-wave-end" v-model="endDate" type="date" />
            <button type="button" class="date-picker-btn" aria-label="选择日期" title="选择日期" @click="openPicker('mpo-wave-end')" />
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
          <span class="lead-title">物料计划波动率</span>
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
          <h2>物料计划波动率</h2>
          <p class="sub">按业务大类·合伙人大组·业务分组逐层展示；单料号波动同波动率1规则</p>
        </div>
      </div>
      <div class="rules-title">
        <h2>LV1·BY计划期次波动率</h2>
        <span>{{ periodCountLabel }}</span>
      </div>
      <p class="sub rules-line">LV1取值口径与剔除规则</p>
      <ul class="rules">
        <li v-for="line in WAVE_RULES" :key="line">{{ line }}</li>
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
                <linearGradient id="waveSkelGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="rgba(47,107,255,0.25)" />
                  <stop offset="100%" stop-color="rgba(47,107,255,0)" />
                </linearGradient>
              </defs>
              <path class="fill" d="M0,200 L40,160 L90,175 L140,120 L190,130 L240,80 L290,95 L340,60 L400,72 L400,240 L0,240 Z" />
              <path class="stroke" d="M0,200 L40,160 L90,175 L140,120 L190,130 L240,80 L290,95 L340,60 L400,72" />
            </svg>
          </div>
        </div>
        <div class="chart-veil" aria-hidden="true">
          <div class="chart-veil-ring" />
          <div class="chart-veil-text"><em>SYNC</em> · 更新图表</div>
        </div>
      </div>
    </section>

    <section class="panel">
      <div class="chart-head">
        <div>
          <h2>LV2 · BY业务大类波动率趋势</h2>
          <p class="sub">各业务大类单料号波动率算术平均</p>
        </div>
        <span class="meta">{{ lv2Meta }}</span>
      </div>
      <div
        ref="wrapLv2"
        class="chart-wrap chart-wrap--trend"
        :class="{ 'is-skeleton': skeleton && !chartsHaveData, 'is-refresh': refreshing }"
      >
        <div v-show="!chartError" ref="lv2El" class="mpo-trend-chart" style="height: 360px" />
        <div class="chart-skel" aria-hidden="true">
          <div class="chart-skel-axis-y" />
          <div class="chart-skel-axis-x" />
          <div class="chart-skel-line">
            <svg viewBox="0 0 400 240" preserveAspectRatio="none" aria-hidden="true">
              <path class="stroke" d="M0,200 L40,160 L90,175 L140,120 L190,130 L240,80 L290,95 L340,60 L400,72" />
            </svg>
          </div>
        </div>
        <div class="chart-veil" aria-hidden="true">
          <div class="chart-veil-ring" />
          <div class="chart-veil-text"><em>SYNC</em> · 更新图表</div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import MpoBoardBack from '../mpo/components/MpoBoardBack.vue'
import { WAVE_RULES } from '../mpo/waveRateAdapter'
import { usePlanWaveRate } from '../mpo/usePlanWaveRate'
import { useMpoBoardPage } from '../mpo/useMpoBoardPage'
import { useMpoEmbed } from '../mpo/useMpoEmbed'
import { useMpoHubLight } from '../mpo/useMpoHubLight'
import { useMpoHubRefresh } from '../mpo/useMpoHubRefresh'
import '../mpo/mpoBoardPage.css'

const route = useRoute()
const embed = useMpoEmbed()
const hubLight = useMpoHubLight()
useMpoBoardPage(embed)

const trendEl = ref<HTMLElement | null>(null)
const lv2El = ref<HTMLElement | null>(null)
const wrapTrend = ref<HTMLElement | null>(null)
const wrapLv2 = ref<HTMLElement | null>(null)

const {
  startDate,
  endDate,
  orgCode,
  orgChoices,
  statusHint,
  headEmpty,
  kpiDisplay,
  metaText,
  periodCountLabel,
  lv2Meta,
  chartError,
  loading,
  refreshing,
  skeleton,
  chartsHaveData,
  loadRows,
} = usePlanWaveRate({ trendEl, lv2El, wrapTrend, wrapLv2 })

useMpoHubRefresh(() => loadRows())

function openPicker(id: string) {
  const input = document.getElementById(id) as HTMLInputElement | null
  if (!input) return
  if (typeof input.showPicker === 'function') input.showPicker()
  else input.focus()
}
</script>

<style src="../mpo/mrp-accuracy.css"></style>

<style scoped>
.rules-title {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin: 0 0 4px;
}

.rules-title h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: #e6ecf8;
}

.rules-title span {
  color: #8c9ab5;
  font-size: 12px;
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
</style>