<template>
  <div class="mps-combo-barline">
    <div v-if="hasData" class="mps-chart-legend">
      <span v-for="item in bars" :key="item.name" class="mps-chart-legend-item">
        <i class="mps-legend-dot" :style="{ background: item.color }"></i>
        <span>{{ item.name }}</span>
      </span>
      <span v-for="item in lines" :key="item.name" class="mps-chart-legend-item">
        <i
          class="mps-legend-symbol"
          :class="{ diamond: item.marker === 'diamond', dashed: item.dashed }"
          :style="{ borderColor: item.color, background: item.marker === 'diamond' ? item.color : '#fff' }"
        ></i>
        <span>{{ item.name }}</span>
      </span>
    </div>

    <div v-if="!hasData" class="mps-chart-empty">暂无数据</div>
    <div v-else class="mps-chart-x-scroll">
    <svg
      class="mps-chart-svg"
      :viewBox="`0 0 ${viewWidth} ${height}`"
      role="img"
      :aria-label="ariaLabel || '柱状与累计折线组合图'"
    >
      <!-- left grid -->
      <g v-for="tick in leftTicks" :key="`l-${tick}`">
        <line
          :x1="pad.l"
          :y1="yLeft(tick)"
          :x2="viewWidth - pad.r"
          :y2="yLeft(tick)"
          stroke="#e3e7f0"
          stroke-width="1"
        />
        <text :x="pad.l - 6" :y="yLeft(tick) + 3.5" text-anchor="end" class="mps-chart-tick">
          {{ formatLeft(tick) }}
        </text>
      </g>
      <template v-if="rightAxis">
        <text
          v-for="tick in rightTicks"
          :key="`r-${tick}`"
          :x="viewWidth - pad.r + 6"
          :y="yRight(tick) + 3.5"
          text-anchor="start"
          class="mps-chart-tick"
        >
          {{ formatRight(tick) }}
        </text>
      </template>

      <!-- bars -->
      <template v-for="(item, si) in bars" :key="item.name">
        <template v-for="(value, index) in item.values" :key="`b-${si}-${index}`">
          <rect
            :x="barX(index, si)"
            :y="yLeft(value)"
            :width="barWidth"
            :height="Math.max(0, yLeft(0) - yLeft(value))"
            rx="1.5"
            :fill="item.color"
          />
          <text
            v-if="value > 0"
            :x="barX(index, si) + barWidth / 2"
            :y="Math.max(pad.t - 4, yLeft(value) - 5)"
            text-anchor="middle"
            class="mps-chart-series-label"
            fill="#1f2937"
          >
            {{ formatBarValue(value) }}
          </text>
        </template>
      </template>

      <!-- lines -->
      <path
        v-for="item in lines"
        :key="`line-${item.name}`"
        :d="linePath(item)"
        fill="none"
        :stroke="item.color"
        :stroke-width="2"
        :stroke-dasharray="item.dashed ? '5 4' : undefined"
        stroke-linejoin="round"
      />
      <template v-for="item in lines" :key="`dots-${item.name}`">
        <template v-for="(value, index) in item.values" :key="`pt-${item.name}-${index}`">
          <rect
            v-if="item.marker === 'diamond'"
            :x="xAt(index) - 4"
            :y="yLine(item, value) - 4"
            width="8"
            height="8"
            :transform="`rotate(45 ${xAt(index)} ${yLine(item, value)})`"
            :fill="item.color"
          />
          <circle
            v-else
            :cx="xAt(index)"
            :cy="yLine(item, value)"
            r="4"
            :fill="item.color"
          />
        </template>
      </template>

      <!-- x labels -->
      <g v-for="(label, index) in labels" :key="`x-${label}-${index}`">
        <text :x="xAt(index)" :y="height - (subLabels ? 20 : 10)" text-anchor="middle" class="mps-chart-x">
          {{ label }}
        </text>
        <text
          v-if="subLabels"
          :x="xAt(index)"
          :y="height - 8"
          text-anchor="middle"
          class="mps-chart-x mps-chart-x-sub"
        >
          {{ subLabels[index] }}
        </text>
      </g>

      <!-- axis titles -->
      <text
        v-if="leftTitle"
        :x="12"
        :y="pad.t + innerH / 2"
        :transform="`rotate(-90 12 ${pad.t + innerH / 2})`"
        text-anchor="middle"
        class="mps-chart-axis-title"
      >
        {{ leftTitle }}
      </text>
      <text
        v-if="rightTitle"
        :x="viewWidth - 10"
        :y="pad.t + innerH / 2"
        :transform="`rotate(90 ${viewWidth - 10} ${pad.t + innerH / 2})`"
        text-anchor="middle"
        class="mps-chart-axis-title"
      >
        {{ rightTitle }}
      </text>
    </svg>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { LineAxis } from './LineChart.vue'

export interface ComboBarSeries {
  name: string
  color: string
  values: number[]
}

export interface ComboLineSeries {
  name: string
  color: string
  values: number[]
  dashed?: boolean
  marker?: 'circle' | 'diamond'
}

const props = withDefaults(
  defineProps<{
    labels: string[]
    subLabels?: string[]
    bars: ComboBarSeries[]
    lines: ComboLineSeries[]
    leftAxis: LineAxis
    rightAxis?: LineAxis
    height?: number
    viewWidth?: number
    barLabelFormat?: (value: number) => string
    leftTitle?: string
    rightTitle?: string
    ariaLabel?: string
  }>(),
  {
    subLabels: undefined,
    rightAxis: undefined,
    height: 300,
    viewWidth: 1000,
    barLabelFormat: (value: number) => String(value),
    leftTitle: '',
    rightTitle: '',
    ariaLabel: '',
  },
)

const hasData = computed(
  () =>
    props.bars.some((item) => item.values.some((value) => Number.isFinite(value))) ||
    props.lines.some((item) => item.values.some((value) => Number.isFinite(value))),
)

const pad = computed(() => ({
  l: 56,
  r: props.rightAxis ? 58 : 16,
  t: 24,
  b: props.subLabels ? 42 : 26,
}))

const innerW = computed(() => props.viewWidth - pad.value.l - pad.value.r)
const innerH = computed(() => props.height - pad.value.t - pad.value.b)
const slot = computed(() => innerW.value / Math.max(1, props.labels.length))
const barWidth = computed(() =>
  Math.min(34, (slot.value * 0.54) / Math.max(1, props.bars.length)),
)
const barGap = 6

function xAt(index: number) {
  return pad.value.l + index * slot.value + slot.value / 2
}

function barX(index: number, seriesIndex: number) {
  const total = props.bars.length * barWidth.value + (props.bars.length - 1) * barGap
  return xAt(index) - total / 2 + seriesIndex * (barWidth.value + barGap)
}

function scaleY(axis: LineAxis) {
  return (value: number) =>
    pad.value.t + innerH.value * (1 - (value - axis.min) / (axis.max - axis.min || 1))
}

const yLeft = computed(() => scaleY(props.leftAxis))
const yRight = computed(() => scaleY(props.rightAxis ?? props.leftAxis))

function yLine(item: ComboLineSeries, value: number) {
  return yRight.value(value)
}

function ticksOf(axis: LineAxis) {
  const result: number[] = []
  const count = Math.round((axis.max - axis.min) / axis.step)
  for (let i = 0; i <= count; i += 1) {
    result.push(Math.round((axis.min + i * axis.step) * 1000) / 1000)
  }
  return result
}

const leftTicks = computed(() => ticksOf(props.leftAxis))
const rightTicks = computed(() => (props.rightAxis ? ticksOf(props.rightAxis) : []))

function formatLeft(value: number) {
  return props.leftAxis.format ? props.leftAxis.format(value) : String(value)
}

function formatRight(value: number) {
  const format = props.rightAxis?.format
  return format ? format(value) : String(value)
}

function formatBarValue(value: number) {
  return props.barLabelFormat(value)
}

function linePath(item: ComboLineSeries) {
  return item.values
    .map((value, index) => `${index === 0 ? 'M' : 'L'} ${xAt(index).toFixed(2)} ${yLine(item, value).toFixed(2)}`)
    .join(' ')
}
</script>
