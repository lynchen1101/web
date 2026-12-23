<template>
  <section id="vol-lines" class="mps-section mps-anchor-section">
    <SectionTitle title="二、各产品线" />

    <div class="mps-chart-grid">
      <article class="mps-card mps-chart-card">
        <h3 class="mps-chart-title">产品线波动率 与 计算量波动比例</h3>
        <ChartCombo :items="comboItems" />
      </article>

      <article class="mps-card mps-chart-card">
        <h3 class="mps-chart-title">产品线3周需求量（件，标注为占比）</h3>
        <ChartBar
          :items="demandItems"
          :max="1600000"
          :ticks="demandTicks"
          :format-tick="fmtInt"
          :bar-width-ratio="0.34"
          :height="310"
          :view-width="620"
          aria-label="产品线3周需求量柱状图"
        />
      </article>
    </div>

    <h3 class="mps-table-title">产品线明细</h3>
    <div class="mps-table-card">
      <div class="mps-table-scroll">
        <table class="mps-table mps-line-table">
          <thead>
            <tr>
              <th class="align-left">产品线</th>
              <th>加权波动率</th>
              <th>计算GAP</th>
              <th>计算量波动比例</th>
              <th>3周需求量</th>
              <th>需求占比</th>
              <th>物料数</th>
              <th>对整体贡献</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="line in paged" :key="line.name">
              <td class="align-left mps-line-name">{{ line.name }}</td>
              <td>{{ line.weightedVolatility.toFixed(1) }}%</td>
              <td :class="{ 'text-up': line.calcGap > 0 }">{{ fmtSignedInt(line.calcGap) }}</td>
              <td :class="line.calcVolRatio >= 0 ? 'text-up' : 'text-down'">
                {{ fmtSignedPct(line.calcVolRatio) }}
              </td>
              <td>{{ fmtInt(line.demand3w) }}</td>
              <td>{{ line.demandShare.toFixed(1) }}%</td>
              <td>{{ line.materialCount }}</td>
              <td class="mps-contribution">{{ line.contribution.toFixed(2) }} pt</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="mps-table-footer">
        <span>共 {{ total }} 条</span>
        <MpsPagination
          :page="page"
          :page-size="pageSize"
          :total="total"
          @update:page="page = $event"
          @update:page-size="pageSize = $event"
        />
      </div>
    </div>

  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import ChartBar, { type BarChartItem } from './ChartBar.vue'
import ChartCombo, { type ComboChartItem } from './ChartCombo.vue'
import SectionTitle from './SectionTitle.vue'
import MpsPagination from './MpsPagination.vue'
import { fmtInt, fmtSignedInt } from '../calc'
import { usePagination } from '../usePagination'
import type { ProductLineSummary } from '../types'

const props = defineProps<{ productLines: ProductLineSummary[] }>()

// 图表按加权波动率降序排列（与原型 2.png 一致），明细表保持贡献降序
const chartLines = computed(() =>
  [...props.productLines].sort((a, b) => b.weightedVolatility - a.weightedVolatility),
)

const { page, pageSize, total, paged } = usePagination(
  computed(() => props.productLines),
)

const comboItems = computed<ComboChartItem[]>(() =>
  chartLines.value.map((line) => ({
    label: line.name,
    barValue: line.weightedVolatility,
    lineValue: line.calcVolRatio,
    showBarLabel: line.name !== '农机',
  })),
)

const demandItems = computed<BarChartItem[]>(() =>
  chartLines.value.map((line) => ({
    label: line.name,
    value: line.demand3w,
    labelText: `${line.demandShare.toFixed(1)}%`,
    color: '#e6a23f',
  })),
)

const demandTicks = [0, 200000, 400000, 600000, 800000, 1000000, 1200000, 1400000, 1600000]

function fmtSignedPct(value: number) {
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(1)}%`
}
</script>
