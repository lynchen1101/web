<template>
  <div class="mpo-mrp-accuracy mpo-demand-fulfill" :class="{ embed, 'hub-light': hubLight }">
    <MpoBoardBack v-if="!embed" />
    <h1>物料需求满足率</h1>
    <p class="hint">{{ statusHint }}</p>

    <section class="panel">
      <p v-if="headEmpty" class="meta">暂无数据</p>
      <div v-else class="head-panel-inner">
        <div class="topbar">
          <span class="lead-title">物料需求满足率</span>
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
          <h2>物料需求满足率</h2>
          <p class="sub">分子=末期次RECEIVE； 分母 = 前期次本期预测总量；L3/整体取各料号满足率算术平均；</p>
        </div>
        <div class="dims">
          <button
            v-for="w in FULFILL_FIXED_WINDOWS"
            :key="w.key"
            type="button"
            :class="{ on: monthKey === w.key }"
            :disabled="loading"
            @click="setMonth(w.key)"
          >
            {{ w.key.slice(5, 7) }}月
          </button>
        </div>
      </div>
      <p v-if="periodHint" class="sub rules-line">{{ periodHint }}</p>
      <div class="rules">
        <div class="rules-head"><b>计算口径</b></div>
        <div v-for="line in FULFILL_RULES" :key="line">{{ line }}</div>
      </div>
      <div class="rules-title">
        <h2>LV2 · 各 L3 品类满足率</h2>
        <span>{{ chartMeta }}</span>
      </div>
      <div v-if="chartError" class="mpo-chart-error">{{ chartError }}</div>
      <div v-else-if="showChartBlock" class="fulfill-split fulfill-chart-wrap">
        <table class="detail-table fulfill-meta">
          <thead>
            <tr>
              <th>L3品类</th>
              <th>料号数</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in tableRows" :key="row.name">
              <td>{{ row.name }}</td>
              <td class="num">{{ row.count.toLocaleString('en-US') }}</td>
            </tr>
          </tbody>
        </table>
        <div class="fulfill-chart">
          <div
            ref="wrapChart"
            class="chart-wrap chart-wrap--bars"
            :class="{ 'is-skeleton': skeleton && !chartsHaveData, 'is-refresh': refreshing }"
          >
            <div ref="chartEl" class="mpo-bars-chart" />
            <div class="chart-skel" aria-hidden="true">
              <div class="chart-skel-axis-y" />
              <div class="chart-skel-axis-x" />
              <div class="chart-skel-hbars">
                <div class="chart-skel-hbar" style="width: 78%" />
                <div class="chart-skel-hbar" style="width: 62%" />
                <div class="chart-skel-hbar" style="width: 88%" />
              </div>
            </div>
            <div class="chart-veil" aria-hidden="true">
              <div class="chart-veil-ring" />
              <div class="chart-veil-text"><em>SYNC</em> · 更新图表</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import MpoBoardBack from '../mpo/components/MpoBoardBack.vue'
import { FULFILL_RULES } from '../mpo/demandFulfillAdapter'
import { useDemandFulfill } from '../mpo/useDemandFulfill'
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
  monthKey,
  statusHint,
  headEmpty,
  kpiDisplay,
  metaText,
  periodHint,
  chartMeta,
  tableRows,
  chartError,
  loading,
  refreshing,
  skeleton,
  chartsHaveData,
  showChartBlock,
  setMonth,
  loadRows,
  FULFILL_FIXED_WINDOWS,
} = useDemandFulfill({ chartEl, wrapEl: wrapChart, demoSeedOnly })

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
.fulfill-chart-wrap {
  margin-top: 8px;
}
</style>