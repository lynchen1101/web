<template>
  <div v-if="!items.length" class="mps-chart-empty">暂无数据</div>
  <div v-else class="mps-chart-x-scroll">
  <svg
    class="mps-chart-svg"
    :viewBox="`0 0 ${viewWidth} ${height}`"
    role="img"
    :aria-label="ariaLabel || '柱状图'"
  >
    <g v-for="tick in ticks" :key="tick">
      <line
        :x1="pad.l"
        :y1="y(tick)"
        :x2="viewWidth - pad.r"
        :y2="y(tick)"
        :stroke="tick === 0 ? '#cbd5e1' : '#e6e9f0'"
        stroke-width="1"
      />
      <text
        :x="pad.l - 8"
        :y="y(tick) + 4"
        text-anchor="end"
        class="mps-chart-tick"
      >
        {{ formatTick(tick) }}
      </text>
    </g>

    <g v-for="(item, index) in items" :key="`${item.label}-${index}`">
      <rect
        v-if="item.value > 0"
        :x="barX(index)"
        :y="y(item.value)"
        :width="barWidth"
        :height="Math.max(0, y(0) - y(item.value))"
        rx="1.5"
        :fill="item.color"
      >
        <title>{{ item.label }}：{{ item.value }}</title>
      </rect>
      <text
        v-if="item.labelText"
        :x="barX(index) + barWidth / 2"
        :y="Math.max(pad.t - 8, y(item.value) - 6)"
        text-anchor="middle"
        class="mps-chart-value"
        :fill="valueLabelColor || '#1f2937'"
      >
        {{ item.labelText }}
      </text>
      <text
        :x="barX(index) + barWidth / 2"
        :y="height - 12"
        text-anchor="middle"
        class="mps-chart-x"
      >
        {{ item.label }}
      </text>
    </g>
  </svg>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

export interface BarChartItem {
  label: string
  value: number
  labelText?: string
  color: string
}

const props = withDefaults(
  defineProps<{
    items: BarChartItem[]
    max: number
    ticks: number[]
    height?: number
    viewWidth?: number
    barWidthRatio?: number
    formatTick?: (value: number) => string
    valueLabelColor?: string
    ariaLabel?: string
  }>(),
  {
    height: 300,
    viewWidth: 1000,
    barWidthRatio: 0.52,
    formatTick: (value: number) => String(value),
    valueLabelColor: '',
    ariaLabel: '',
  },
)

const pad = { l: 56, r: 16, t: 28, b: 36 }

const height = computed(() => props.height)
const viewWidth = computed(() => props.viewWidth)
const innerW = computed(() => viewWidth.value - pad.l - pad.r)
const innerH = computed(() => height.value - pad.t - pad.b)
const slot = computed(() => innerW.value / Math.max(1, props.items.length))
const barWidth = computed(() => Math.min(64, slot.value * props.barWidthRatio))

function y(value: number) {
  return pad.t + innerH.value * (1 - value / (props.max || 1))
}

function barX(index: number) {
  return pad.l + index * slot.value + (slot.value - barWidth.value) / 2
}
</script>
