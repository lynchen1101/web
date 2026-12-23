<template>
  <div class="mps-line-chart">
    <div v-if="legend === 'top' && series.length && hasData" class="mps-chart-legend" :class="`style-${legendStyle}`">
      <span v-for="item in series" :key="item.name" class="mps-chart-legend-item">
        <i
          v-if="legendStyle === 'box'"
          class="mps-legend-box"
          :style="{
            borderColor: item.color,
            borderStyle: item.dashed ? 'dashed' : 'solid',
            background: item.area ? colorWithAlpha(item.color, 0.12) : '#fff',
          }"
        ></i>
        <i
          v-else
          class="mps-legend-line"
          :style="{
            borderTopColor: item.color,
            borderTopStyle: item.dashed ? 'dashed' : 'solid',
          }"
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
      :aria-label="ariaLabel || '折线图'"
    >
      <!-- grid & y ticks -->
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
      <g v-if="rightAxis">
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
      </g>

      <!-- areas -->
      <template v-for="item in series" :key="`area-${item.name}`">
        <path
          v-if="item.area && item.values.length"
          :d="areaPath(item)"
          :fill="item.color"
          opacity="0.10"
        />
      </template>

      <!-- lines -->
      <path
        v-for="item in series"
        :key="`line-${item.name}`"
        :d="linePath(item)"
        fill="none"
        :stroke="item.color"
        :stroke-width="2.2"
        :stroke-dasharray="item.dashed ? '5 4' : undefined"
        stroke-linejoin="round"
        stroke-linecap="round"
      />

      <!-- markers & labels -->
      <template v-for="item in series" :key="`dots-${item.name}`">
        <template v-for="(value, index) in item.values" :key="`pt-${item.name}-${index}`">
          <rect
            v-if="item.marker === 'diamond'"
            :x="xAt(index) - 3.2"
            :y="pointY(item, value) - 3.2"
            width="6.4"
            height="6.4"
            :transform="`rotate(45 ${xAt(index)} ${pointY(item, value)})`"
            :fill="item.color"
          />
          <circle
            v-else-if="item.marker !== 'none'"
            :cx="xAt(index)"
            :cy="pointY(item, value)"
            r="3.2"
            fill="#ffffff"
            :stroke="item.color"
            stroke-width="1.8"
          />
        </template>
      </template>

      <!-- labels (collision-adjusted per x index) -->
      <g class="mps-chart-label-layer">
        <text
          v-for="label in labelItems"
          :key="`${label.key}-${label.y.toFixed(1)}`"
          :x="label.x"
          :y="label.y"
          text-anchor="middle"
          class="mps-chart-series-label"
          :fill="label.color"
        >
          {{ label.text }}
        </text>
      </g>

      <!-- axis titles -->
      <text
        v-if="leftTitle"
        :x="10"
        :y="pad.t + innerH / 2"
        :transform="`rotate(-90 10 ${pad.t + innerH / 2})`"
        text-anchor="middle"
        class="mps-chart-axis-title"
      >
        {{ leftTitle }}
      </text>
      <text
        v-if="rightTitle"
        :x="viewWidth - 8"
        :y="pad.t + innerH / 2"
        :transform="`rotate(90 ${viewWidth - 8} ${pad.t + innerH / 2})`"
        text-anchor="middle"
        class="mps-chart-axis-title"
      >
        {{ rightTitle }}
      </text>

      <!-- x labels -->
      <g v-for="(label, index) in labels" :key="`x-${label}-${index}`">
        <text
          v-if="rotateX"
          :x="xAt(index)"
          :y="height - 14"
          :transform="`rotate(-45 ${xAt(index)} ${height - 14})`"
          text-anchor="end"
          class="mps-chart-x"
        >
          {{ label }}
        </text>
        <text
          v-else
          :x="xAt(index)"
          :y="height - 10"
          text-anchor="middle"
          class="mps-chart-x"
          :class="{ 'is-dense': labels.length > 20 }"
        >
          {{ label }}
        </text>
      </g>
    </svg>
    </div>

    <div v-if="legend === 'bottom' && series.length && hasData" class="mps-chart-legend" :class="`style-${legendStyle}`">
      <span v-for="item in series" :key="item.name" class="mps-chart-legend-item">
        <i
          v-if="legendStyle === 'box'"
          class="mps-legend-box"
          :style="{
            borderColor: item.color,
            borderStyle: item.dashed ? 'dashed' : 'solid',
            background: item.area ? colorWithAlpha(item.color, 0.12) : '#fff',
          }"
        ></i>
        <i
          v-else
          class="mps-legend-line"
          :style="{
            borderTopColor: item.color,
            borderTopStyle: item.dashed ? 'dashed' : 'solid',
          }"
        ></i>
        <span>{{ item.name }}</span>
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

export interface LineAxis {
  min: number
  max: number
  step: number
  format?: (value: number) => string
  title?: string
}

export interface LineSeries {
  name: string
  color: string
  values: number[]
  axis?: 'left' | 'right'
  dashed?: boolean
  area?: boolean
  marker?: 'circle' | 'diamond' | 'none'
  showLabels?: boolean
  showLastLabel?: boolean
  labelPosition?: 'above' | 'below'
  labelColor?: string
  labelFormat?: (value: number) => string
  labelOffset?: number
}

const props = withDefaults(
  defineProps<{
    labels: string[]
    series: LineSeries[]
    leftAxis: LineAxis
    rightAxis?: LineAxis
    height?: number
    viewWidth?: number
    legend?: 'top' | 'bottom' | 'none'
    legendStyle?: 'box' | 'line'
    rotateX?: boolean
    ariaLabel?: string
    leftTitle?: string
    rightTitle?: string
  }>(),
  {
    rightAxis: undefined,
    height: 280,
    viewWidth: 1000,
    legend: 'top',
    legendStyle: 'box',
    rotateX: false,
    ariaLabel: '',
    leftTitle: '',
    rightTitle: '',
  },
)

const pad = computed(() => ({
  l: 44,
  r: props.rightAxis ? 46 : 16,
  t: 22,
  b: props.rotateX ? 58 : 28,
}))

const hasData = computed(() =>
  props.series.some((item) => item.values.some((value) => Number.isFinite(value))),
)

const innerW = computed(() => props.viewWidth - pad.value.l - pad.value.r)
const innerH = computed(() => props.height - pad.value.t - pad.value.b)

function xAt(index: number) {
  const count = props.labels.length
  if (count <= 1) return pad.value.l + innerW.value / 2
  return pad.value.l + (index / (count - 1)) * innerW.value
}

function scaleY(axis: LineAxis) {
  return (value: number) =>
    pad.value.t + innerH.value * (1 - (value - axis.min) / (axis.max - axis.min || 1))
}

const yLeft = computed(() => scaleY(props.leftAxis))
const yRight = computed(() => scaleY(props.rightAxis ?? props.leftAxis))

function pointY(item: LineSeries, value: number) {
  return item.axis === 'right' ? yRight.value(value) : yLeft.value(value)
}

function ticksOf(axis: LineAxis) {
  const result: number[] = []
  for (let value = axis.min; value <= axis.max + 1e-6; value += axis.step) {
    result.push(Math.round(value * 1000) / 1000)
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

function linePath(item: LineSeries) {
  return item.values
    .map((value, index) => `${index === 0 ? 'M' : 'L'} ${xAt(index).toFixed(2)} ${pointY(item, value).toFixed(2)}`)
    .join(' ')
}

function areaPath(item: LineSeries) {
  if (!item.values.length) return ''
  const base = item.axis === 'right' ? yRight.value(props.rightAxis?.min ?? 0) : yLeft.value(props.leftAxis.min)
  const line = item.values
    .map((value, index) => `${index === 0 ? 'M' : 'L'} ${xAt(index).toFixed(2)} ${pointY(item, value).toFixed(2)}`)
    .join(' ')
  const lastX = xAt(item.values.length - 1).toFixed(2)
  const firstX = xAt(0).toFixed(2)
  return `${line} L ${lastX} ${base.toFixed(2)} L ${firstX} ${base.toFixed(2)} Z`
}

function formatSeriesValue(item: LineSeries, value: number) {
  if (item.labelFormat) return item.labelFormat(value)
  return `${value.toFixed(1)}%`
}

function labelY(item: LineSeries, value: number) {
  const base = pointY(item, value)
  const offset = item.labelOffset ?? (item.labelPosition === 'below' ? 13 : -7)
  return base + offset
}

function labelX(index: number) {
  const raw = xAt(index)
  const margin = 16
  return Math.min(Math.max(raw, pad.value.l + margin), props.viewWidth - pad.value.r - margin)
}

interface LabelItem {
  key: string
  x: number
  y: number
  text: string
  color: string
}

const labelItems = computed<LabelItem[]>(() => {
  const grouped = new Map<number, { key: string; y: number; text: string; color: string; order: number }[]>()
  props.series.forEach((item, seriesIndex) => {
    item.values.forEach((value, index) => {
      const visible = item.showLabels || (item.showLastLabel && index === item.values.length - 1)
      if (!visible) return
      const bucket = grouped.get(index) ?? []
      bucket.push({
        key: `${seriesIndex}-${index}`,
        y: labelY(item, value),
        text: formatSeriesValue(item, value),
        color: item.labelColor || item.color,
        order: seriesIndex,
      })
      grouped.set(index, bucket)
    })
  })

  const gap = 12
  const minY = pad.value.t + 12
  const maxY = props.height - 24
  const result: LabelItem[] = []
  grouped.forEach((bucket, index) => {
    bucket.sort((a, b) => a.y - b.y || a.order - b.order)
    for (let i = 1; i < bucket.length; i += 1) {
      if (bucket[i].y - bucket[i - 1].y < gap) bucket[i].y = bucket[i - 1].y + gap
    }
    const overflowBottom = bucket[bucket.length - 1].y - maxY
    if (overflowBottom > 0) bucket.forEach((item) => (item.y -= overflowBottom))
    const overflowTop = minY - bucket[0].y
    if (overflowTop > 0) bucket.forEach((item) => (item.y += overflowTop))
    bucket.forEach((item) => {
      result.push({ key: item.key, x: labelX(index), y: item.y, text: item.text, color: item.color })
    })
  })
  return result
})

function colorWithAlpha(hex: string, alpha: number) {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return hex
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}
</script>
