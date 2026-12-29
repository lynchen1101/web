<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { NButton, NInput, NModal, NSelect } from 'naive-ui'
import { useRouter } from 'vue-router'
import { api } from '../api'
import PageSpin from '../components/PageSpin.vue'
import type { SemanticMetricSummary, SemanticOverview } from '../types'

const router = useRouter()
const loading = ref(false)
const error = ref('')
const rows = ref<SemanticMetricSummary[]>([])
const overview = ref<SemanticOverview | null>(null)
const status = ref('')
const domain = ref('')
const keyword = ref('')
const showCreate = ref(false)
const creating = ref(false)
const form = ref({ id: '', title: '', domain: 'MRP运营' })
const createError = ref('')

const statusOptions = [
  { label: '全部状态', value: '' },
  { label: '已发布', value: 'published' },
  { label: '草稿', value: 'draft' },
  { label: '待发布', value: 'ready' },
  { label: '已停用', value: 'disabled' },
]
const domainOptions = computed(() => {
  const values = Array.from(new Set(rows.value.map(item => item.domain).filter(Boolean)))
  return [{ label: '全部领域', value: '' }, ...values.map(value => ({ label: value, value }))]
})

async function load() {
  loading.value = true
  error.value = ''
  try {
    overview.value = await api.semanticOverview()
    rows.value = await api.listSemanticMetrics({
      status: status.value || undefined,
      domain: domain.value || undefined,
      q: keyword.value.trim() || undefined,
    })
  } catch (err) {
    error.value = err instanceof Error ? err.message : '加载失败'
  } finally {
    loading.value = false
  }
}

async function createMetric() {
  const id = form.value.id.trim()
  const title = form.value.title.trim()
  const domain = form.value.domain.trim()
  if (!/^[a-z][a-z0-9_]{1,62}$/.test(id)) {
    createError.value = '指标 ID 需为小写字母开头，2–63 位小写字母、数字或下划线'
    return
  }
  if (!title || !domain) {
    createError.value = '业务名和领域不能为空'
    return
  }
  creating.value = true
  createError.value = ''
  try {
    const created = await api.createSemanticMetric({
      id,
      title,
      domain,
    })
    showCreate.value = false
    form.value = { id: '', title: '', domain: 'MRP运营' }
    await router.push(`/semantic/metrics/${created.id}`)
  } catch (err) {
    createError.value = err instanceof Error ? err.message : '新建失败'
  } finally {
    creating.value = false
  }
}

function openCreate() {
  form.value = { id: '', title: '', domain: 'MRP运营' }
  createError.value = ''
  showCreate.value = true
}

function statusText(value: string) {
  return ({ published: '已发布', draft: '草稿', ready: '待发布', validating: '校验中', disabled: '已停用' } as Record<string, string>)[value] || value
}

onMounted(() => {
  void load()
})
</script>

<template>
  <PageSpin :show="loading" class="semantic-page page">
    <Teleport defer to="#workspace-actions">
      <n-button quaternary @click="router.push('/semantic/glossary')">业务语义</n-button>
      <n-button quaternary @click="router.push('/semantic/metadata')">元数据</n-button>
      <n-button quaternary @click="router.push('/semantic/releases')">发布记录</n-button>
      <n-button quaternary @click="router.push('/semantic/llm')">大模型</n-button>
      <n-button quaternary @click="router.push('/semantic/docs')">文档知识</n-button>
      <n-button type="primary" @click="openCreate">新建指标</n-button>
    </Teleport>

    <p v-if="error" class="banner">{{ error }}</p>
    <div class="list-head">
      <div>
        <h1>语义中心指标</h1>
        <p class="muted">维护口径、样例和发布版本。当前发布版 {{ overview?.publishedVersion || '—' }}</p>
      </div>
    </div>

    <div class="counts" v-if="overview">
      <div><b>{{ overview.counts.published || 0 }}</b><span>已发布</span></div>
      <div><b>{{ overview.counts.draft || 0 }}</b><span>草稿</span></div>
      <div><b>{{ overview.counts.ready || 0 }}</b><span>待发布</span></div>
      <div><b>{{ overview.counts.disabled || 0 }}</b><span>已停用</span></div>
    </div>

    <div class="filters">
      <n-select v-model:value="status" :options="statusOptions" style="width: 140px" @update:value="load" />
      <n-select v-model:value="domain" :options="domainOptions" style="width: 160px" @update:value="load" />
      <n-input v-model:value="keyword" placeholder="搜索指标 ID 或名称" style="width: 240px" @keyup.enter="load" />
      <n-button @click="load">筛选</n-button>
    </div>

    <section class="panel">
      <table class="table">
        <thead>
          <tr>
            <th>指标 ID</th>
            <th>业务名</th>
            <th>领域</th>
            <th>口径摘要</th>
            <th>状态</th>
            <th>发布版本</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="!rows.length">
            <td colspan="7" class="muted">没有符合条件的指标。</td>
          </tr>
          <tr v-for="row in rows" :key="row.id">
            <td><code>{{ row.id }}</code></td>
            <td>{{ row.title }}</td>
            <td>{{ row.domain }}</td>
            <td class="formula" :title="row.formula || ''">{{ row.formula || '—' }}</td>
            <td>{{ statusText(row.status) }}</td>
            <td>{{ row.publishedVersion || '—' }}</td>
            <td class="actions">
              <button type="button" @click="router.push(`/semantic/metrics/${row.id}`)">编辑</button>
            </td>
          </tr>
        </tbody>
      </table>
    </section>

    <n-modal v-model:show="showCreate" preset="card" title="新建指标" style="max-width: 480px">
      <div class="form">
        <label>指标 ID <n-input v-model:value="form.id" placeholder="如 supplier_ontime_rate" /></label>
        <p class="hint">小写字母开头，2–63 位小写字母、数字或下划线</p>
        <label>业务名 <n-input v-model:value="form.title" placeholder="显示名称" /></label>
        <label>领域 <n-input v-model:value="form.domain" placeholder="如 MRP运营" /></label>
        <p v-if="createError" class="create-error">{{ createError }}</p>
      </div>
      <template #footer>
        <n-button @click="showCreate = false">取消</n-button>
        <n-button type="primary" :loading="creating" @click="createMetric">创建草稿</n-button>
      </template>
    </n-modal>
  </PageSpin>
</template>

<style scoped>
.semantic-page.page { padding: 20px 24px 32px; overflow: auto; height: 100%; }
.list-head { margin-bottom: 16px; }
.list-head h1 { margin: 0 0 4px; font-size: 22px; }
.muted { color: #8491a5; font-size: 13px; }
.banner { color: #c2410c; margin: 0 0 12px; }
.counts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 16px; }
.counts div { background: #fff; border: 1px solid #e8edf5; border-radius: 12px; padding: 14px 16px; }
.counts b { display: block; font-size: 22px; }
.counts span { color: #8491a5; font-size: 12px; }
.filters { display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; }
.panel { background: #fff; border-radius: 12px; border: 1px solid #e8edf5; overflow: auto; }
.table { width: 100%; border-collapse: collapse; font-size: 14px; table-layout: fixed; }
.table th, .table td { padding: 12px 14px; text-align: left; border-bottom: 1px solid #eef2f8; vertical-align: top; }
.table th { font-weight: 600; color: #5c6b82; background: #f8fafc; }
.table th:nth-child(1), .table td:nth-child(1) { width: 168px; }
.table th:nth-child(2), .table td:nth-child(2) { width: 148px; }
.table th:nth-child(3), .table td:nth-child(3) { width: 112px; }
.table th:nth-child(5), .table td:nth-child(5) { width: 84px; }
.table th:nth-child(6), .table td:nth-child(6) { width: 96px; }
.table th:nth-child(7), .table td:nth-child(7) { width: 64px; }
.table td.formula {
  white-space: normal;
  overflow-wrap: anywhere;
  color: #5c6b82;
  line-height: 1.5;
}
.actions button { border: 0; background: transparent; color: #3167f6; cursor: pointer; }
.form label { display: block; margin-bottom: 14px; font-size: 13px; color: #5c6b82; }
.form label:has(+ .hint) { margin-bottom: 4px; }
.hint { margin: 0 0 12px; color: #8491a5; font-size: 12px; }
.create-error { margin: 0 0 12px; color: #c2410c; font-size: 13px; }
.form :deep(.n-input) { margin-top: 6px; }
code { font-size: 13px; background: #f1f5f9; padding: 2px 6px; border-radius: 4px; }
</style>
