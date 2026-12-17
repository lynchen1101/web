<template>
  <div class="mpo-mrp-accuracy" :class="{ embed, 'hub-light': hubLight }">
    <MpoBoardBack v-if="!embed" />
    <h1>物料承诺达成率</h1>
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
          <span class="lead-title">物料承诺达成率</span>
          <div class="center">
            <span class="status">正常</span>
            <span class="value">{{ kpiDisplay ?? '—' }}</span>
          </div>
          <span class="meta">{{ metaText }}</span>
        </div>
        <div class="top">
          <span class="top-label">TOP物料</span>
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
          <h2>物料承诺达成率</h2>
          <p class="sub">实际到料 ÷ MIN(供应商承诺, 叫料计划)，按周桶</p>
        </div>
      </div>
      <div
        ref="wrapChart"
        class="chart-wrap chart-wrap--trend"
        :class="{ 'is-skeleton': skeleton && !chartsHaveData, 'is-refresh': refreshing }"
      >
        <div v-if="chartError" class="mpo-chart-error">{{ chartError }}</div>
        <div v-show="!chartError" ref="chartEl" class="mpo-trend-chart" />
        <div class="chart-skel" aria-hidden="true">
          <div class="chart-skel-axis-y" />
          <div class="chart-skel-axis-x" />
          <div class="chart-skel-tick" style="left: 14px; top: 52px; width: 28px" />
          <div class="chart-skel-tick" style="left: 14px; top: 112px; width: 22px" />
          <div class="chart-skel-tick" style="left: 14px; top: 172px; width: 26px" />
          <div class="chart-skel-hbars">
            <div class="chart-skel-hbar" style="width: 28%; height: 80%" />
            <div class="chart-skel-hbar" style="width: 32%; height: 45%" />
            <div class="chart-skel-hbar" style="width: 36%; height: 95%" />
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
import MpoDateOrgQuery from '../mpo/components/MpoDateOrgQuery.vue'
import { useCommitAchieve } from '../mpo/useCommitAchieve'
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
  topItems,
  chartError,
  loading,
  refreshing,
  skeleton,
  chartsHaveData,
  loadRows,
  thresholdColor,
  formatPct,
} = useCommitAchieve({ chartEl, wrapEl: wrapChart, demoSeedOnly })

useMpoHubRefresh(() => loadRows())
</script>

<style src="../mpo/mrp-accuracy.css"></style>

<style scoped>
.top {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px dashed rgba(140, 154, 181, 0.65);
}

.mpo-chart-error {
  margin: 0;
  padding: 40px 12px;
  text-align: center;
  color: #8c9ab5;
  font-size: 13px;
}
</style>