<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts'
import type { AskChartKind, AskChartModel } from '../askChart'

const props = defineProps<{
  model: AskChartModel
  kind: AskChartKind
}>()

const el = ref<HTMLElement | null>(null)
let chart: echarts.ECharts | null = null

function option() {
  if (props.kind === 'pie') {
    return {
      tooltip: { trigger: 'item' },
      series: [{
        type: 'pie',
        radius: ['36%', '68%'],
        data: props.model.labels.map((label, index) => ({
          name: label,
          value: props.model.series[0]?.data[index] ?? 0,
        })),
      }],
    }
  }
  return {
    tooltip: { trigger: 'axis' },
    legend: { top: 0 },
    grid: { left: 40, right: 16, top: 36, bottom: 32 },
    xAxis: { type: 'category', data: props.model.labels, axisLabel: { hideOverlap: true } },
    yAxis: { type: 'value' },
    series: props.model.series.map(item => ({
      name: item.name,
      type: props.kind,
      data: item.data,
      smooth: props.kind === 'line',
    })),
  }
}

function render() {
  if (!el.value) return
  if (!chart || chart.getDom() !== el.value) {
    chart?.dispose()
    chart = echarts.init(el.value)
  }
  chart.setOption(option(), true)
  chart.resize()
}

onMounted(() => {
  render()
  window.addEventListener('resize', render)
})

watch(() => [props.model, props.kind], render, { deep: true })

onBeforeUnmount(() => {
  window.removeEventListener('resize', render)
  chart?.dispose()
  chart = null
})
</script>

<template>
  <div ref="el" class="ask-chart"></div>
</template>

<style scoped>
.ask-chart { width: 100%; height: 260px; margin-top: 12px; }
</style>
