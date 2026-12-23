<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ChartPanel from '../components/ChartPanel.vue'
import GridView from '../components/GridView.vue'
import PageSpin from '../components/PageSpin.vue'
import { api, downloadReport } from '../api'
import { normalizeLayout, normalizeTemplate, type ReportParam, type Template } from '../grid'
import type { ChartView } from '../types'

const route = useRoute()
const router = useRouter()
const id = computed(() => Number(route.params.id))
const name = ref('')
const description = ref('')
const updatedAt = ref('')
const template = ref<Template | null>(null)
const params = ref<ReportParam[]>([])
const values = ref<Record<string, string>>({})
const charts = ref<ChartView[]>([])
const pageLayout = computed(() => normalizeLayout(template.value?.layout))
const error = ref('')
const loading = ref(true)

function payload() {
  const next: Record<string, string> = {}
  for (const [key, value] of Object.entries(values.value)) next[key] = value == null ? '' : String(value)
  return next
}

async function load(useDefaults = false) {
  loading.value = true
  error.value = ''
  try {
    const detail = await api.getReport(id.value)
    name.value = detail.name
    description.value = detail.description || ''
    updatedAt.value = detail.updatedAt?.replace('T', ' ').slice(0, 16) || ''
    params.value = detail.template.params || []
    if (useDefaults) {
    const next: Record<string, string> = {}
    for (const param of params.value) {
      if (param.type === 'range') {
        const [from, to] = (param.defaultValue || '').split(',')
        next[`${param.name}From`] = (from || '').trim()
        next[`${param.name}To`] = (to || '').trim()
      } else {
        next[param.name] = param.defaultValue || ''
      }
    }
    values.value = next
    }
    const preview = await api.previewReport(id.value, payload())
    template.value = normalizeTemplate(preview.template)
    charts.value = preview.charts || []
  } catch (err) {
    error.value = err instanceof Error ? err.message : '预览失败'
  } finally {
    loading.value = false
  }
}

async function exportFile(kind: 'excel' | 'pdf') {
  error.value = ''
  try {
    await downloadReport(id.value, kind, payload())
  } catch (err) {
    error.value = err instanceof Error ? err.message : '导出失败'
  }
}

function printPage() {
  window.print()
}

function optionsOf(param: ReportParam) {
  return (param.options || '').split(/[\n,]/).map((item) => item.trim()).filter(Boolean)
}

onMounted(() => load(true))
</script>

<template>
  <PageSpin :show="loading" fill content-class="page">
    <Teleport defer to="#workspace-actions">
      <span class="crumb-sep" aria-hidden="true">/</span>
      <strong class="doc-title">{{ name || '预览' }}</strong>
      <span class="spacer"></span>
      <div class="bar-actions">
        <button type="button" class="quiet" @click="router.push(`/designer/${id}`)">设计</button>
        <button type="button" class="quiet" @click="printPage">打印</button>
        <button type="button" class="quiet" @click="exportFile('pdf')">导出 PDF</button>
        <button class="primary" type="button" @click="exportFile('excel')">导出 Excel</button>
      </div>
    </Teleport>
    <p v-if="error" class="banner">{{ error }}</p>
    <div v-if="template" class="preview-body">
      <div class="preview-main">
        <div class="preview-paper">
          <header class="report-heading">
            <div><h1>{{ name }}</h1><p v-if="description">{{ description }}</p></div>
            <small v-if="updatedAt">报表更新于 {{ updatedAt }}</small>
          </header>
          <template v-for="block in pageLayout" :key="block">
          <form v-if="block === 'filter' && params.length" class="paper-head" @submit.prevent="load(false)">
            <label v-for="param in params" :key="param.name">
              {{ param.label || param.name }}
              <select v-if="param.type === 'select'" v-model="values[param.name]">
                <option value="">全部</option>
                <option v-for="option in optionsOf(param)" :key="option" :value="option">{{ option }}</option>
              </select>
              <span v-else-if="param.type === 'range'" class="inline">
                <input v-model="values[param.name + 'From']" :placeholder="'从'" />
                <input v-model="values[param.name + 'To']" :placeholder="'到'" />
              </span>
              <input
                v-else
                v-model="values[param.name]"
                :type="param.type === 'number' ? 'number' : param.type === 'date' ? 'date' : 'text'"
                :placeholder="param.defaultValue || ''"
              />
            </label>
            <button class="primary" type="submit">查询</button>
          </form>
          <GridView v-else-if="block === 'table'" :template="template" :charts="charts" readonly document />
          <div v-else-if="block === 'chart' && charts.length" class="charts">
            <ChartPanel v-for="(chart, index) in charts" :key="`${chart.title}-${index}`" :chart="chart" />
          </div>
          </template>
        </div>
      </div>
    </div>
    <p v-else-if="!loading" class="muted" style="padding: 16px">没有可预览的内容</p>
  </PageSpin>
</template>
