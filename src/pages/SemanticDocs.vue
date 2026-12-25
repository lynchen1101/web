<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { NButton, NInput, NSwitch } from 'naive-ui'
import { useRouter } from 'vue-router'
import { api } from '../api'
import PageSpin from '../components/PageSpin.vue'
import type { AskDocument } from '../types'

const router = useRouter()
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const docs = ref<AskDocument[]>([])
const editing = ref<AskDocument>(emptyDoc())

function emptyDoc(): AskDocument {
  return { id: '', title: '', tags: '', content: '', enabled: true }
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    docs.value = await api.listAskDocuments()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '加载失败'
  } finally {
    loading.value = false
  }
}

function edit(doc?: AskDocument) {
  editing.value = doc ? { ...doc } : emptyDoc()
}

async function save() {
  saving.value = true
  error.value = ''
  try {
    await api.saveAskDocument({
      id: editing.value.id || undefined,
      title: editing.value.title,
      tags: editing.value.tags,
      content: editing.value.content,
      enabled: editing.value.enabled !== false,
    })
    editing.value = emptyDoc()
    await load()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '保存失败'
  } finally {
    saving.value = false
  }
}

async function remove(id: string) {
  if (!window.confirm('删除这篇文档？')) return
  error.value = ''
  try {
    await api.deleteAskDocument(id)
    if (editing.value.id === id) editing.value = emptyDoc()
    await load()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '删除失败'
  }
}

onMounted(() => {
  void load()
})
</script>

<template>
  <PageSpin :show="loading" class="semantic-docs page">
    <Teleport defer to="#workspace-actions">
      <n-button quaternary @click="router.push('/semantic/metrics')">返回指标列表</n-button>
      <n-button type="primary" :loading="saving" @click="save">保存文档</n-button>
    </Teleport>
    <p v-if="error" class="banner">{{ error }}</p>
    <div class="list-head">
      <h1>文档知识</h1>
      <p class="muted">维护口径说明、业务规则和问数约定。启用后的文档会用于定义类问题和回答引用。</p>
    </div>
    <div class="layout">
      <section>
        <article v-for="doc in docs" :key="doc.id" class="doc">
          <div>
            <b>{{ doc.title }}</b>
            <small>{{ doc.tags || '未标注' }} · {{ doc.enabled === false ? '停用' : '启用' }}</small>
            <p>{{ doc.content }}</p>
          </div>
          <div class="doc-actions">
            <n-button size="small" @click="edit(doc)">编辑</n-button>
            <n-button size="small" @click="remove(doc.id)">删除</n-button>
          </div>
        </article>
        <p v-if="!docs.length" class="muted">还没有文档。</p>
      </section>
      <aside>
        <h2>{{ editing.id ? '编辑文档' : '新建文档' }}</h2>
        <label>标题 <n-input v-model:value="editing.title" /></label>
        <label>标签 <n-input v-model:value="editing.tags" placeholder="用逗号分隔" /></label>
        <label>正文 <n-input v-model:value="editing.content" type="textarea" :rows="10" /></label>
        <label class="switch">启用 <n-switch v-model:value="editing.enabled" /></label>
        <n-button @click="edit()">清空</n-button>
      </aside>
    </div>
  </PageSpin>
</template>

<style scoped>
.semantic-docs.page { padding: 20px 24px 32px; overflow: auto; height: 100%; }
.banner { color: #c2410c; margin: 0 0 12px; }
.list-head h1 { margin: 0; font-size: 22px; }
.muted { color: #8491a5; font-size: 13px; }
.layout { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 16px; margin-top: 16px; }
section, aside { background: #fff; border: 1px solid #e8edf5; border-radius: 12px; padding: 16px; }
.doc { display: flex; justify-content: space-between; gap: 12px; padding: 12px 0; border-bottom: 1px solid #eef2f8; }
.doc small, .doc p { display: block; color: #5c6b82; }
.doc p { margin: 6px 0 0; white-space: pre-wrap; }
.doc-actions { display: flex; gap: 8px; align-items: flex-start; }
aside h2 { margin: 0 0 12px; font-size: 16px; }
aside label { display: block; margin-bottom: 12px; font-size: 13px; color: #5c6b82; }
aside :deep(.n-input) { margin-top: 6px; }
.switch { display: flex; align-items: center; gap: 8px; }
@media (max-width: 980px) { .layout { grid-template-columns: 1fr; } }
</style>
