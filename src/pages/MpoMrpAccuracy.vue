<template>
  <div class="mpo-mrp-accuracy" :class="{ embed, 'hub-light': hubLight }">
    <MpoBoardBack v-if="!embed" />
    <h1>物料计划准确率</h1>
    <p class="hint">{{ statusHint }}</p>

    <section class="panel">
      <div class="filters">
        <label>
          期次
          <select v-model="periodCode" class="sel" @change="onPeriodChange">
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
          <select v-model="orgCode" class="sel" @change="() => loadRows()">
            <option value="">全部组织</option>
            <option v-for="o in orgChoices" :key="o" :value="o">{{ o }}</option>
          </select>
        </label>
        <button type="button" class="btn-refresh" :disabled="loading" @click="() => loadRows({ refreshOrgChoices: true })">查询</button>
      </div>
    </section>

    <section class="panel">
      <p v-if="headEmpty" class="meta">暂无数据</p>
      <div v-else class="head-panel-inner">
        <div class="topbar">
          <span class="lead-title">物料计划准确率</span>
          <div class="center">
            <span class="status">正常</span>
            <span class="value">{{ kpiDisplay ?? '-' }}</span>
          </div>
          <span class="meta">{{ dimension }} 维度 · {{ dimensionPointCount }}个日期点</span>
        </div>
        <div class="top">
          <span class="top-label">TOP物料 · {{ dimension }}</span>
          <div class="top-list">
            <div v-for="(item, i) in topItems" :key="item.name" class="top-item">
              <span>{{ i + 1 }}</span>
              <span>{{ item.name }}</span>
              <b :style="{ color: thresholdColor(item.value) }">{{ formatPct(item.value) }}</b>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="panel">
      <div class="chart-head">
        <div>
          <h2>物料计划准确率</h2>
          <p class="sub">实际 / 计划，按 DUN-WEEK / DUN-DAY / DUN-TIME 维度</p>
        </div>
        <div class="dims">
          <button
            v-for="d in MRP_ACCURACY_FIGURES"
            :key="d"
            type="button"
            :class="{ on: dimension === d }"
            @click="() => setDimension(d)"
          >
            {{ d }}
          </button>
        </div>
      </div>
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
              <path
                class="fill"
                d="M0,200 L40,160 L90,175 L140,120 L190,130 L240,80 L290,95 L340,60 L400,72 L400,240 L0,240 Z"
              />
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
          <h2>LV2 · 品类准确率</h2>
          <p class="sub">（固定前4类+其余升序）</p>
        </div>
        <span class="meta">{{ lv2Meta }}</span>
      </div>
      <div
        ref="wrapBars"
        class="chart-wrap chart-wrap--bars"
        :class="{ 'is-skeleton': skeleton && !chartsHaveData, 'is-refresh': refreshing }"
      >
        <div v-show="!chartError" ref="barsEl" class="mpo-bars-chart" />
        <div class="chart-skel" aria-hidden="true">
          <div class="chart-skel-axis-y" />
          <div class="chart-skel-axis-x" />
          <div class="chart-skel-hbars">
            <div class="chart-skel-hbar" style="width: 78%" />
            <div class="chart-skel-hbar" style="width: 62%" />
            <div class="chart-skel-hbar" style="width: 88%" />
            <div class="chart-skel-hbar" style="width: 55%" />
            <div class="chart-skel-hbar" style="width: 70%" />
            <div class="chart-skel-hbar" style="width: 48%" />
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
import { MRP_ACCURACY_FIGURES, useMrpAccuracy } from '../mpo/useMrpAccuracy'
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
const barsEl = ref<HTMLElement | null>(null)
const wrapTrend = ref<HTMLElement | null>(null)
const wrapBars = ref<HTMLElement | null>(null)

const {
  periodCode,
  periodOptions,
  orgCode,
  orgChoices,
  dimension,
  statusHint,
  headEmpty,
  kpiDisplay,
  topItems,
  dimensionPointCount,
  lv2Meta,
  chartError,
  loading,
  refreshing,
  skeleton,
  displayStartEnd,
  loadRows,
  onPeriodChange,
  setDimension,
  thresholdColor,
  formatPct,
  chartsHaveData,
} = useMrpAccuracy({
  trendEl,
  barsEl,
  wrapTrend,
  wrapBars,
  routeFigure: (route.query.series_key || route.query.figure) as string | undefined,
})

useMpoHubRefresh(() => loadRows())
</script>

<style src="../mpo/mrp-accuracy.css"></style>

<style scoped>
.mpo-chart-error {
  margin: 0;
  padding: 40px 12px;
  text-align: center;
  color: #8c9ab5;
  font-size: 13px;
}
</style>