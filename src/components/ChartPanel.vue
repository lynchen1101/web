<script setup lang="ts">
import { computed } from 'vue'
import type { ChartView } from '../types'

const props = defineProps<{ chart: ChartView; compact?: boolean }>()
const width = 580
const height = 280
const pad = { l: 56, r: 20, t: 24, b: 40 }
const palette = ['#507ff7', '#20a682', '#eea947', '#d95966', '#8272dc', '#43a8d1', '#5C6B82', '#D4A017']

const typeLabel = computed(() => ({ bar: '柱状图', line: '折线图', pie: '饼图' })[props.chart.type] || '图表')

// 自动合并同名分类并求和，避免重复标签堆叠；柱状图与饼图按数值降序排列，折线图保持原顺序
const series = computed(() => {
  const cats = props.chart.categories || []
  const vals = props.chart.values || []
  const map = new Map<string, number>()
  cats.forEach((raw, index) => {
    const key = String(raw ?? '')
    map.set(key, (map.get(key) || 0) + (Number(vals[index]) || 0))
  })
  const items = Array.from(map.entries()).map(([label, value]) => ({ label, value }))
  if (props.chart.type !== 'line') {
    items.sort((a, b) => b.value - a.value)
  }
  return items
})

const max = computed(() => Math.max(1, ...series.value.map((item) => item.value)))

// 分类名较长或数量较多时，柱状图自动采用水平条形图，防止 X 轴标签截断或重叠
const useHorizontalBar = computed(() => {
  if (props.chart.type !== 'bar' || props.compact) return false
  const items = series.value
  return items.length > 0 && (items.some((item) => item.label.length > 4) || items.length > 6)
})

const hBarHeight = computed(() => Math.max(200, Math.min(360, series.value.slice(0, 10).length * 30 + 28)))

const hBars = computed(() => {
  const items = series.value.slice(0, 10)
  const labelW = 112
  const valueW = 64
  const innerW = width - labelW - valueW - 12
  const rowH = 28
  return items.map((item, index) => {
    const w = Math.max(2, (item.value / max.value) * innerW)
    return {
      x: labelW,
      y: 12 + index * rowH,
      w,
      h: 18,
      label: item.label,
      value: item.value,
      color: index === 0 ? palette[0] : '#88aafa',
    }
  })
})

const labelStep = computed(() => {
  const count = series.value.length
  const maxLabels = props.compact ? 4 : 8
  return Math.max(1, Math.ceil(count / maxLabels))
})

const yTicks = computed(() => {
  const innerH = height - pad.t - pad.b
  const steps = props.compact ? 2 : 4
  return Array.from({ length: steps + 1 }, (_, index) => {
    const ratio = index / steps
    const value = max.value * (1 - ratio)
    return {
      y: pad.t + innerH * ratio,
      label: formatNum(value),
    }
  })
})

const bars = computed(() => {
  const items = series.value
  const count = Math.max(items.length, 1)
  const innerW = width - pad.l - pad.r
  const innerH = height - pad.t - pad.b
  const slot = innerW / count
  const gap = Math.max(slot - 48, slot * 0.5)
  return items.map((item, index) => {
    const h = (item.value / max.value) * innerH
    return {
      x: pad.l + index * slot + gap / 2,
      y: pad.t + innerH - h,
      w: Math.max(4, slot - gap),
      h,
      value: item.value,
      label: item.label,
      showLabel: index % labelStep.value === 0,
    }
  })
})

const linePoints = computed(() => {
  const items = series.value
  const count = items.length
  const innerW = width - pad.l - pad.r
  const innerH = height - pad.t - pad.b
  return items.map((item, index) => {
    const x = pad.l + (count <= 1 ? innerW / 2 : (index / (count - 1)) * innerW)
    const y = pad.t + innerH - (item.value / max.value) * innerH
    return {
      x,
      y,
      value: item.value,
      label: item.label,
      showLabel: index % labelStep.value === 0,
    }
  })
})

const linePath = computed(() => linePoints.value.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' '))

const slices = computed(() => {
  const items = series.value
  const total = items.reduce((sum, item) => sum + Math.max(item.value, 0), 0) || 1
  let angle = -Math.PI / 2
  const cx = 110
  const cy = 120
  const radius = 82
  return items.map((item, index) => {
    const number = Math.max(item.value, 0)
    const portion = number / total
    const pct = `${(portion * 100).toFixed(1)}%`
    const start = angle
    const end = angle + portion * Math.PI * 2
    angle = end
    const color = palette[index % palette.length]
    if (portion >= 0.999) {
      return { d: `M ${cx} ${cy - radius} A ${radius} ${radius} 0 1 1 ${cx - 0.01} ${cy - radius} Z`, color, label: item.label, value: number, pct }
    }
    const x1 = cx + radius * Math.cos(start)
    const y1 = cy + radius * Math.sin(start)
    const x2 = cx + radius * Math.cos(end)
    const y2 = cy + radius * Math.sin(end)
    const large = end - start > Math.PI ? 1 : 0
    return { d: `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} Z`, color, label: item.label, value: number, pct }
  })
})

function short(text: string, limit = 8) {
  return text.length > limit ? `${text.slice(0, limit)}…` : text
}

function formatNum(value: number) {
  if (Math.abs(value) >= 10000) return `${(value / 10000).toFixed(1)}w`
  if (Math.abs(value) >= 1000) return `${(value / 1000).toFixed(1)}k`
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}
</script>

<template>
  <article class="chart-card" :class="{ compact }">
    <h3>{{ chart.title || '图表' }} <span class="muted">{{ typeLabel }}</span></h3>
    <p v-if="!series.length" class="chart-empty">没有数据</p>
    <svg v-else-if="chart.type === 'pie'" class="chart-svg" :viewBox="`0 0 ${width} ${height}`">
      <path v-for="(slice, index) in slices" :key="index" :d="slice.d" :fill="slice.color">
        <title>{{ slice.label }}: {{ slice.value.toLocaleString() }} ({{ slice.pct }})</title>
      </path>
      <g v-for="(slice, index) in slices.slice(0, 8)" :key="`legend-${index}`">
        <rect :x="230" :y="20 + index * 24" width="12" height="12" rx="2" :fill="slice.color" />
        <text :x="248" :y="30 + index * 24">{{ short(slice.label, 10) }} · {{ formatNum(slice.value) }} ({{ slice.pct }})</text>
      </g>
    </svg>
    <svg v-else-if="useHorizontalBar" class="chart-svg" :viewBox="`0 0 ${width} ${hBarHeight}`">
      <g v-for="(bar, index) in hBars" :key="index">
        <text :x="bar.x - 8" :y="bar.y + 13" text-anchor="end">{{ short(bar.label, 9) }}</text>
        <rect :x="bar.x" :y="bar.y" :width="bar.w" :height="bar.h" rx="3" :fill="bar.color">
          <title>{{ bar.label }}: {{ bar.value.toLocaleString() }}</title>
        </rect>
        <text :x="bar.x + bar.w + 6" :y="bar.y + 13" text-anchor="start">{{ formatNum(bar.value) }}</text>
      </g>
    </svg>
    <svg v-else class="chart-svg" :viewBox="`0 0 ${width} ${height}`">
      <g v-for="(tick, index) in yTicks" :key="`y-${index}`">
        <line :x1="pad.l" :y1="tick.y" :x2="width - pad.r" :y2="tick.y" stroke="#e2e8f0" stroke-dasharray="3 3" />
        <text :x="pad.l - 6" :y="tick.y + 4" text-anchor="end">{{ tick.label }}</text>
      </g>
      <line :x1="pad.l" :y1="pad.t" :x2="pad.l" :y2="height - pad.b" stroke="#cbd5e1" />
      <line :x1="pad.l" :y1="height - pad.b" :x2="width - pad.r" :y2="height - pad.b" stroke="#cbd5e1" />
      <template v-if="chart.type === 'line'">
        <path v-if="linePoints.length > 1" :d="`${linePath} L${width-pad.r} ${height-pad.b} H${pad.l} Z`" fill="#507ff71a" />
        <path :d="linePath" fill="none" :stroke="palette[0]" stroke-width="2.5" />
        <circle v-for="(point, index) in linePoints" :key="index" :cx="point.x" :cy="point.y" r="3.5" fill="white" :stroke="palette[0]" stroke-width="2">
          <title>{{ point.label }}: {{ point.value.toLocaleString() }}</title>
        </circle>
        <template v-if="linePoints.length <= 10">
          <text v-for="(point, index) in linePoints" :key="`val-${index}`" :x="point.x" :y="Math.max(12, point.y - 8)" text-anchor="middle">{{ formatNum(point.value) }}</text>
        </template>
        <template v-for="(point, index) in linePoints" :key="`label-${index}`">
          <text v-if="point.showLabel" :x="point.x" :y="height - 12" text-anchor="middle">{{ short(point.label, 6) }}</text>
        </template>
      </template>
      <template v-else>
        <rect v-for="(bar, index) in bars" :key="index" :x="bar.x" :y="bar.y" :width="bar.w" :height="bar.h" rx="2" :fill="palette[0]">
          <title>{{ bar.label }}: {{ bar.value.toLocaleString() }}</title>
        </rect>
        <template v-for="(bar, index) in bars" :key="`label-${index}`">
          <text v-if="bar.showLabel" :x="bar.x + bar.w / 2" :y="height - 12" text-anchor="middle">{{ short(bar.label, 6) }}</text>
        </template>
      </template>
    </svg>
  </article>
</template>
