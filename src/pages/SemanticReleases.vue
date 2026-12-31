<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { NButton } from 'naive-ui'
import { useRouter } from 'vue-router'
import { api } from '../api'
import PageSpin from '../components/PageSpin.vue'
import type { SemanticRelease } from '../types'

const router = useRouter()
const loading = ref(false)
const error = ref('')
const rows = ref<SemanticRelease[]>([])
const current = ref<SemanticRelease | null>(null)

async function load() {
  loading.value = true
  error.value = ''
  try {
    rows.value = await api.listSemanticReleases()
    const live = rows.value.find(item => item.current) || rows.value[0]
    current.value = live ? await api.getSemanticRelease(live.version) : null
  } catch (err) {
    error.value = err instanceof Error ? err.message : '加载失败'
  } finally {
    loading.value = false
  }
}

async function open(version: string) {
  error.value = ''
  try {
    current.value = await api.getSemanticRelease(version)
  } catch (err) {
    error.value = err instanceof Error ? err.message : '读取版本失败'
  }
}

async function rollback(version: string) {
  if (!window.confirm(`回滚到 ${version}？系统会生成一个新的发布版本。`)) return
  error.value = ''
  try {
    await api.rollbackSemanticRelease(version)
    await load()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '回滚失败'
  }
}

onMounted(() => {
  void load()
})
</script>

<template>
  <PageSpin :show="loading" class="semantic-releases page">
    <Teleport defer to="#workspace-actions">
      <n-button quaternary @click="router.push('/semantic/metrics')">返回指标列表</n-button>
    </Teleport>
    <p v-if="error" class="banner">{{ error }}</p>
    <div class="list-head">
      <h1>发布记录</h1>
      <p class="muted">每次发布或回滚都会生成新的语义层版本。问数只使用当前发布版。</p>
    </div>
    <div class="layout">
      <section class="panel">
        <table class="table">
          <thead>
            <tr>
              <th>版本</th>
              <th>摘要</th>
              <th>发布人</th>
              <th>时间</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.version">
              <td>
                <button type="button" class="link" @click="open(row.version)">{{ row.version }}</button>
                <small v-if="row.current">当前</small>
              </td>
              <td>{{ row.summary }}</td>
              <td>{{ row.publisher }}</td>
              <td>{{ row.publishedAt?.slice(0, 19).replace('T', ' ') }}</td>
              <td>
                <button v-if="!row.current" type="button" class="link" @click="rollback(row.version)">回滚到此版本</button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
      <aside v-if="current" class="panel detail">
        <h2>{{ current.version }}</h2>
        <p class="muted">{{ current.summary }}</p>
        <ul>
          <li v-for="metric in current.metrics || []" :key="metric.id">{{ metric.title }} · {{ metric.id }}</li>
        </ul>
      </aside>
    </div>
  </PageSpin>
</template>

<style scoped>
.semantic-releases.page { padding: 20px 24px 32px; overflow: auto; height: 100%; }
.list-head h1 { margin: 0 0 4px; font-size: 22px; }
.muted { color: #8491a5; font-size: 13px; }
.banner { color: #c2410c; margin: 0 0 12px; }
.layout { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(260px, .8fr); gap: 16px; }
.panel { background: #fff; border: 1px solid #e8edf5; border-radius: 12px; overflow: auto; }
.table { width: 100%; border-collapse: collapse; font-size: 14px; }
.table th, .table td { padding: 12px 14px; text-align: left; border-bottom: 1px solid #eef2f8; }
.table th { font-weight: 600; color: #5c6b82; background: #f8fafc; }
.link { border: 0; background: transparent; color: #3167f6; cursor: pointer; }
small { margin-left: 6px; color: #3167f6; }
.detail { padding: 16px; }
.detail h2 { margin: 0 0 8px; }
.detail ul { padding-left: 18px; }
@media (max-width: 980px) { .layout { grid-template-columns: 1fr; } }
</style>
