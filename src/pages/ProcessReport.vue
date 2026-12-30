<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { notifyEmbedReady } from '../embed'
import { api } from '../api'
import { loadAsset } from '../boards/assets'
import { tabs, filterOptions, normalize, processSummary, type Row, type Tab } from '../boards/process'
import ReportChart from '../boards/ReportChart.vue'
import ProcessDetails from '../boards/ProcessDetails.vue'
import ChangeProgress from '../boards/ChangeProgress.vue'
import KittingHeat from '../boards/KittingHeat.vue'
import PageSpin from '../components/PageSpin.vue'

const route = useRoute()
const router = useRouter()
const tab = computed<Tab>(() => {
  const key = String(route.query.tab ?? '').replace(/\.html$/, '')
  return Object.hasOwn(tabs,key) ? key as Tab : 'completion'
})
const fallbackDates = { start_date:'2026-11-01', end_date:'2027-02-06' }
const filters = ref<Record<string,string>>({})
function isoDate(value: Date) {
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return `${value.getFullYear()}-${month}-${day}`
}
function defaultDates(current: Tab) {
  if (current !== 'completion') return fallbackDates
  const end = new Date()
  const start = new Date(end)
  start.setDate(start.getDate() - 59)
  return { start_date: isoDate(start), end_date: isoDate(end) }
}
const options = shallowRef<ReturnType<typeof filterOptions>>([])
const rows = shallowRef<Row[]>([])
const loading = ref(false)
const error = ref('')
const summary = computed(() => processSummary(tab.value, rows.value))
let request = 0
async function load(refresh = false) {
  const ticket = ++request
  const current = tab.value
  const body = Object.fromEntries(Object.entries(filters.value).filter(([,value]) => value))
  loading.value = true
  error.value = ''
  try {
    if (body.start_date && body.end_date && body.start_date > body.end_date) throw new Error('开始日期不能晚于结束日期')
    await loadAsset('/process-plan/data-config.js')
    const config = (window as Window & { PpDataConfig?: { datasets: Record<Tab,number> } }).PpDataConfig
    const id = config?.datasets[current]
    if (!id) throw new Error('未配置当前报表的数据集')
    const result = await api.runDataset(id, undefined, body)
    if (ticket !== request) return
    rows.value = normalize(result.rows)
    if (refresh || !options.value.length) options.value = filterOptions(current, rows.value)
  } catch (e) {
    if (ticket === request) error.value = e instanceof Error ? e.message : '报表加载失败'
  } finally {
    if (ticket === request) loading.value = false
  }
}
function reset() {
  filters.value = { ...defaultDates(tab.value) }
  void load(true)
}
onMounted(() => {
  requestAnimationFrame(() => notifyEmbedReady('/process'))
})
watch(tab, current => {
  rows.value = []
  options.value = filterOptions(current, [])
  filters.value = {
    start_date:String(route.query.start_date || defaultDates(current).start_date),
    end_date:String(route.query.end_date || defaultDates(current).end_date),
  }
  void load(true)
}, { immediate:true })
</script>

<template>
  <PageSpin :show="loading" fill content-class="report-view">
    <Teleport defer to="#workspace-actions">
      <span class="spacer"></span>
      <button :disabled="loading" @click="load()">{{ loading ? '加载中…' : '刷新数据' }}</button>
    </Teleport>
    <header class="report-heading">
      <div><h1>加工计划运营指标</h1><p>查看工单完工率、齐套情况与在制工单执行进度。</p></div>
    </header>
    <nav class="report-tabs" aria-label="加工计划报表">
      <button v-for="(label,key) in tabs" :key="key" :class="{ active:tab===key }" :aria-current="tab===key ? 'page' : undefined"
        @click="router.replace({query:{...route.query,tab:key}})">{{ label }}</button>
    </nav>
    <form class="report-box report-filters" @submit.prevent="load()">
      <label>开始日期<input v-model="filters.start_date" type="date"></label>
      <label>结束日期<input v-model="filters.end_date" type="date"></label>
      <label v-for="field in options" :key="field.key">{{ field.label }}
        <select :value="filters[field.key] || ''" @change="filters[field.key] = ($event.target as HTMLSelectElement).value">
          <option value="">全部</option><option v-for="value in field.options" :key="value">{{ value }}</option>
        </select>
      </label>
      <button class="primary" :disabled="loading">查询</button>
      <button type="button" :disabled="loading" @click="reset">重置</button>
    </form>
    <p v-if="error" role="alert" class="banner">{{ error }}</p>
    <div v-else-if="loading && !rows.length" class="report-box" style="min-height: 320px" />
    <ChangeProgress v-else-if="tab==='change'" :rows="rows"/>
    <div v-else-if="!rows.length" class="report-box muted">当前条件下暂无数据。</div>
    <template v-else>
      <div class="report-metrics">
        <article v-for="card in summary.cards" :key="card.label" class="report-box">
          <span>{{ card.label }}</span><strong>{{ card.value }}</strong><small v-if="card.hint">{{ card.hint }}</small>
        </article>
      </div>
      <div v-if="summary.charts.length" class="report-charts">
        <ReportChart v-for="chart in summary.charts" :key="chart.title" :chart="chart"/>
      </div>
      <KittingHeat v-if="tab==='kitting'" :rows="rows" />
      <ProcessDetails :key="tab" :tab="tab" :records="summary.detail" :total="summary.total"/>
    </template>
  </PageSpin>
</template>
