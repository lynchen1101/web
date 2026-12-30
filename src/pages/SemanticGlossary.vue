<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { NButton, NInput } from 'naive-ui'
import { useRouter } from 'vue-router'
import { api } from '../api'
import PageSpin from '../components/PageSpin.vue'
import type { SemanticCheck, SemanticGlossaryDoc } from '../types'

const router = useRouter()
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const version = ref('')
const dirty = ref(false)
const tab = ref<'terms' | 'aliases' | 'time'>('terms')
const checks = ref<SemanticCheck[]>([])
const draft = ref<SemanticGlossaryDoc>(emptyDoc())
const aliasRows = ref<Array<{ id: string; text: string }>>([])
const dimensionRows = ref<Array<{ id: string; text: string }>>([])

function emptyDoc(): SemanticGlossaryDoc {
  return { terms: [], aliases: { metrics: {}, dimensions: {} }, time: [] }
}

function fill(next: SemanticGlossaryDoc) {
  draft.value = {
    terms: next.terms || [],
    aliases: {
      metrics: next.aliases?.metrics || {},
      dimensions: next.aliases?.dimensions || {},
    },
    time: (next.time || []).map(item => ({ ...item, phrases: item.phrases || [] })),
  }
  aliasRows.value = Object.entries(draft.value.aliases.metrics).map(([id, values]) => ({ id, text: values.join('，') }))
  dimensionRows.value = Object.entries(draft.value.aliases.dimensions).map(([id, values]) => ({ id, text: values.join('，') }))
}

function payload(): SemanticGlossaryDoc {
  const metrics: Record<string, string[]> = {}
  aliasRows.value.forEach(row => {
    metrics[row.id] = row.text.split(/[,，\n]/).map(item => item.trim()).filter(Boolean)
  })
  const dimensions: Record<string, string[]> = {}
  dimensionRows.value.forEach(row => {
    dimensions[row.id] = row.text.split(/[,，\n]/).map(item => item.trim()).filter(Boolean)
  })
  return {
    terms: draft.value.terms,
    aliases: { metrics, dimensions },
    time: draft.value.time.map(item => ({
      ...item,
      phrases: Array.isArray(item.phrases) ? item.phrases : String(item.phrases || '').split(/[,，\n]/).map(value => value.trim()).filter(Boolean),
    })),
  }
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const state = await api.getSemanticGlossary()
    version.value = state.publishedVersion || ''
    dirty.value = state.dirty
    fill(state.draft)
  } catch (err) {
    error.value = err instanceof Error ? err.message : '加载失败'
  } finally {
    loading.value = false
  }
}

async function save() {
  saving.value = true
  error.value = ''
  try {
    const state = await api.saveSemanticGlossary(payload())
    dirty.value = state.dirty
    fill(state.draft)
  } catch (err) {
    error.value = err instanceof Error ? err.message : '保存失败'
  } finally {
    saving.value = false
  }
}

async function validate() {
  error.value = ''
  try {
    await save()
    const result = await api.validateSemanticGlossary()
    checks.value = result.checks
    if (!result.ok) error.value = '校验未通过，请按失败项修改后再发布。'
  } catch (err) {
    error.value = err instanceof Error ? err.message : '校验失败'
  }
}

async function publish() {
  error.value = ''
  try {
    await save()
    const result = await api.publishSemanticGlossary()
    await load()
    checks.value = [{ name: 'publish', ok: true, message: `已发布为 ${result.version}` }]
  } catch (err) {
    error.value = err instanceof Error ? err.message : '发布失败'
  }
}

function addTerm() {
  draft.value.terms.push({ term: '', definition: '' })
}

function addTime() {
  draft.value.time.push({ id: '', phrases: [], resolve: '' })
}

onMounted(() => {
  void load()
})
</script>

<template>
  <PageSpin :show="loading" class="semantic-glossary page">
    <Teleport defer to="#workspace-actions">
      <n-button quaternary @click="router.push('/semantic/metrics')">返回指标列表</n-button>
      <n-button :loading="saving" @click="save">保存草稿</n-button>
      <n-button @click="validate">提交校验</n-button>
      <n-button type="primary" @click="publish">发布业务语义</n-button>
    </Teleport>
    <p v-if="error" class="banner">{{ error }}</p>
    <div class="list-head">
      <h1>业务语义</h1>
      <p class="muted">维护术语、别名和时间说法。草稿不会进入问数，发布后生成新版本。当前发布版 {{ version || '—' }}{{ dirty ? ' · 有未发布修改' : '' }}</p>
    </div>
    <div class="tabs">
      <button type="button" :class="{ current: tab === 'terms' }" @click="tab = 'terms'">术语</button>
      <button type="button" :class="{ current: tab === 'aliases' }" @click="tab = 'aliases'">别名</button>
      <button type="button" :class="{ current: tab === 'time' }" @click="tab = 'time'">时间说法</button>
    </div>

    <section v-if="tab === 'terms'" class="panel">
      <article v-for="(item, index) in draft.terms" :key="index" class="card">
        <label>术语 <n-input v-model:value="item.term" /></label>
        <label>定义 <n-input v-model:value="item.definition" type="textarea" :rows="2" /></label>
        <label>绑定指标 ID（可选） <n-input v-model:value="item.metricId" placeholder="留空则不参与指标匹配" /></label>
      </article>
      <n-button @click="addTerm">新增术语</n-button>
    </section>

    <section v-else-if="tab === 'aliases'" class="panel">
      <h2>指标别名</h2>
      <article v-for="row in aliasRows" :key="row.id" class="card">
        <label>{{ row.id }} <n-input v-model:value="row.text" type="textarea" :rows="2" /></label>
      </article>
      <h2>维度别名</h2>
      <article v-for="row in dimensionRows" :key="row.id" class="card">
        <label>{{ row.id }} <n-input v-model:value="row.text" type="textarea" :rows="2" /></label>
      </article>
    </section>

    <section v-else class="panel">
      <article v-for="(item, index) in draft.time" :key="index" class="card">
        <label>ID <n-input v-model:value="item.id" /></label>
        <label>说法 <n-input :value="(item.phrases || []).join('，')" @update:value="item.phrases = String($event).split(/[,，\n]/).map(value => value.trim()).filter(Boolean)" /></label>
        <label>解析规则 <n-input v-model:value="item.resolve" /></label>
      </article>
      <n-button @click="addTime">新增时间说法</n-button>
    </section>

    <ul v-if="checks.length" class="checks">
      <li v-for="item in checks" :key="item.name" :class="{ bad: !item.ok }">
        {{ item.name }} · {{ item.ok ? (item.message || '通过') : (item.message || '未通过') }}
      </li>
    </ul>
  </PageSpin>
</template>

<style scoped>
.semantic-glossary.page { padding: 20px 24px 32px; overflow: auto; height: 100%; }
.list-head h1 { margin: 0 0 4px; font-size: 22px; }
.muted { color: #8491a5; font-size: 13px; }
.banner { color: #c2410c; margin: 0 0 12px; }
.tabs { display: flex; gap: 8px; margin: 16px 0; }
.tabs button { border: 1px solid #e8edf5; background: #fff; border-radius: 999px; padding: 6px 12px; cursor: pointer; }
.tabs button.current { background: #3167f6; color: #fff; border-color: #3167f6; }
.panel { background: #fff; border: 1px solid #e8edf5; border-radius: 12px; padding: 16px; }
.card { border: 1px solid #eef2f8; border-radius: 10px; padding: 12px; margin-bottom: 12px; }
.card label { display: block; margin-bottom: 10px; font-size: 13px; color: #5c6b82; }
.card :deep(.n-input) { margin-top: 6px; }
h2 { margin: 8px 0 12px; font-size: 16px; }
.checks { padding-left: 18px; }
.checks .bad { color: #c2410c; }
</style>
