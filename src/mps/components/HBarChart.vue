<template>
  <div v-if="!items.length" class="mps-chart-empty">暂无数据</div>
  <div v-else class="mps-chart-x-scroll">
  <svg
    class="mps-chart-svg"
    :viewBox="`0 0 ${viewWidth} ${totalHeight}`"
    role="img"
    :aria-label="ariaLabel || '横向条形图'"
  >
    <g v-for="tick in ticks" :key="tick">
      <line
        :x1="x(tick)"
        :y1="pad.t"
        :x2="x(tick)"
        :y2="totalHeight - pad.b"
        stroke="#e6e9f0"
        stroke-width="1"
      />
      <text :x="x(tick)" :y="totalHeight - 10" text-anchor="middle" class="mps-chart-tick">
        {{ formatTick(tick) }}
      </text>
    </g>

    <g v-for="(item, index) in items" :key="item.label">
      <text
        :x="pad.l - 8"
        :y="rowY(index) + rowH / 2 + 3.5"
        text-anchor="end"
        class="mps-chart-x"
      >
        {{ item.label }}
      </text>
      <rect
        :x="pad.l"
        :y="rowY(index)"
        :width="Math.max(0, x(item.value) - pad.l)"
        :height="rowH * 0.56"
        rx="2"
        :fill="item.color"
      >
        <title>{{ item.label }}：{{ item.value }}</title>
      </rect>
      <text
        v-if="showValues"
        :x="x(item.value) + 6"
        :y="rowY(index) + rowH / 2 + 3.5"
        text-anchor="start"
        class="mps-chart-series-label"
        fill="#374151"
      >
        {{ item.value }}
      </text>
    </g>
  </svg>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

export interface HBarItem {
  label: string
  value: number
  color: string
}

const props = withDefaults(
  defineProps<{
    items: HBarItem[]
    max: number
    ticks: number[]
    formatTick?: (value: number) => string
    viewWidth?: number
    rowHeight?: number
    showValues?: boolean
    ariaLabel?: string
  }>(),
  {
    formatTick: (value: number) => String(value),
    viewWidth: 1000,
    rowHeight: 34,
    showValues: false,
    ariaLabel: '',
  },
)

const pad = { l: 104, r: 44, t: 8, b: 26 }
const rowH = computed(() => props.rowHeight)
const innerW = computed(() => props.viewWidth - pad.l - pad.r)
const totalHeight = computed(() => pad.t + props.items.length * rowH.value + pad.b)

function x(value: number) {
  return pad.l + (value / (props.max || 1)) * innerW.value
}

function rowY(index: number) {
  return pad.t + index * rowH.value + (rowH.value * 0.44) / 2
}
</script>
