<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { loadAsset, type Chart, type ChartOption } from './assets'

interface Instance {
  setOption(option: ChartOption, replace: boolean): void
  resize(): void
  dispose(): void
}
const props = defineProps<{ chart: Chart; hideTitle?: boolean }>()
const host = ref<HTMLElement>()
const failed = ref(false)
let instance: Instance | undefined
let observer: ResizeObserver | undefined

function draw() {
  instance?.setOption({
    color: ['#507ff7', '#20a682', '#efa644', '#8272dc', '#47b5d1', '#e06c74'],
    textStyle: { fontFamily: 'Segoe UI, Microsoft YaHei', color: '#62728b', fontSize: 12 },
    tooltip: { trigger: 'axis', confine: true, renderMode: 'richText' },
    grid: { left: 8, right: 16, top: 44, bottom: 8, containLabel: true },
    ...props.chart.option,
  }, true)
}
onMounted(async () => {
  try {
    await loadAsset('/vendor/echarts.min.js')
    if (!host.value) return
    const { echarts } = window as Window & { echarts?: { init(el: HTMLElement): Instance } }
    if (!echarts) throw new Error('ECharts 不可用')
    instance = echarts.init(host.value)
    draw()
    observer = new ResizeObserver(() => instance?.resize())
    observer.observe(host.value)
  } catch {
    failed.value = true
  }
})
watch(() => props.chart, draw)
onBeforeUnmount(() => {
  observer?.disconnect()
  instance?.dispose()
})
</script>

<template>
  <section class="report-box">
    <h3 v-if="!hideTitle">{{ chart.title }}</h3>
    <p v-if="failed" role="alert">图表加载失败，请刷新页面重试。</p>
    <div ref="host" role="img" :aria-label="chart.title" :style="{ height: `${chart.height ?? 280}px` }"></div>
  </section>
</template>
