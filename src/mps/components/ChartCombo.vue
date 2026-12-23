<template>
  <div class="mps-combo-chart">
    <svg
      class="mps-chart-svg"
      :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
      role="img"
      aria-label="产品线波动率与计算量波动比例组合图"
    >
      <g v-for="tick in ticks" :key="tick">
        <line
          :x1="pad.l"
          :y1="y(tick)"
          :x2="WIDTH - pad.r"
          :y2="y(tick)"
          :stroke="tick === 0 ? '#9aa7bd' : '#e6e9f0'"
          stroke-width="1"
        />
        <text :x="pad.l - 8" :y="y(tick) + 4" text-anchor="end" class="mps-chart-tick">
          {{ tick }}%
        </text>
      </g>

      <g v-for="(item, index) in items" :key="item.label">
        <rect
          v-if="item.barValue > 0"
          :x="centerX(index) - BAR_WIDTH / 2"
          :y="y(item.barValue)"
          :width="BAR_WIDTH"
          :height="Math.max(0, y(0) - y(item.barValue))"
          rx="1.5"
          fill="#3568ef"
        >
          <title>{{ item.label }} 加权波动率：{{ item.barValue.toFixed(1) }}%</title>
        </rect>
        <text
          v-if="item.showBarLabel !== false"
          :x="centerX(index)"
          :y="Math.max(pad.t - 6, y(item.barValue) - 6)"
          text-anchor="middle"
          class="mps-chart-value"
          fill="#1f2937"
        >
          {{ item.barValue.toFixed(1) }}%
        </text>
      </g>

      <path :d="linePath" fill="none" stroke="#e6a23f" stroke-width="2.4" stroke-linejoin="round" />

      <g v-for="(item, index) in items" :key="`line-${item.label}`">
        <circle
          :cx="centerX(index)"
          :cy="y(item.lineValue)"
          r="4.5"
          fill="#e6a23f"
          stroke="#ffffff"
          stroke-width="2"
        >
          <title>{{ item.label }} 计算量波动比例：{{ formatLineValue(item.lineValue) }}</title>
        </circle>
        <text
          :x="centerX(index)"
          :y="lineLabelY(item)"
          text-anchor="middle"
          class="mps-chart-line-label"
          :fill="item.lineValue > 0 ? '#c0392b' : '#1e7a4c'"
        >
          {{ formatLineValue(item.lineValue) }}
        </text>
        <text
          :x="centerX(index)"
          :y="HEIGHT - 24"
          text-anchor="middle"
          class="mps-chart-x"
        >
          {{ item.label }}
        </text>
      </g>
    </svg>

    <div class="mps-legend">
      <span class="mps-legend-item">
        <i class="mps-legend-swatch" style="background: #e6a23f"></i>
        计算量波动比例（线，带正负号）
      </span>
      <span class="mps-legend-item">
        <i class="mps-legend-swatch" style="background: #3568ef"></i>
        加权波动率（柱）
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

export interface ComboChartItem {
  label: string
  barValue: number
  lineValue: number
  showBarLabel?: boolean
}

const props = defineProps<{
  items: ComboChartItem[]
}>()

const WIDTH = 560
const HEIGHT = 270
const pad = { l: 46, r: 14, t: 26, b: 44 }
const BAR_WIDTH = 34
const ticks = [-20, -10, 0, 10, 20, 30, 40, 50]
const yMin = -20
const yMax = 50

const innerW = WIDTH - pad.l - pad.r
const innerH = HEIGHT - pad.t - pad.b

function y(value: number) {
  return pad.t + innerH * (1 - (value - yMin) / (yMax - yMin))
}

function centerX(index: number) {
  const slot = innerW / Math.max(1, props.items.length)
  return pad.l + index * slot + slot / 2
}

const linePath = computed(() =>
  props.items
    .map((item, index) => `${index === 0 ? 'M' : 'L'} ${centerX(index)} ${y(item.lineValue)}`)
    .join(' '),
)

function formatLineValue(value: number) {
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(1)}%`
}

function lineLabelY(item: ComboChartItem) {
  const base = y(item.lineValue)
  return item.lineValue > 0 ? base - 12 : base + 16
}
</script>
