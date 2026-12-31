<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { NButton, NInput } from 'naive-ui'
import { useRouter } from 'vue-router'
import { api } from '../api'
import PageSpin from '../components/PageSpin.vue'

const router = useRouter()
const loading = ref(false)
const saving = ref(false)
const testing = ref(false)
const error = ref('')
const notice = ref('')
const enabled = ref(false)
const apiKeySet = ref(false)
const saved = ref(false)
const form = ref({
  baseUrl: '',
  apiKey: '',
  model: 'deepseek-chat',
})

async function load() {
  loading.value = true
  error.value = ''
  try {
    const state = await api.getLlmSettings()
    form.value.baseUrl = state.baseUrl || ''
    form.value.model = state.model || 'deepseek-chat'
    form.value.apiKey = ''
    enabled.value = state.enabled
    apiKeySet.value = state.apiKeySet
    saved.value = state.saved
  } catch (err) {
    error.value = err instanceof Error ? err.message : '加载失败'
  } finally {
    loading.value = false
  }
}

async function save() {
  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    const state = await api.saveLlmSettings({
      baseUrl: form.value.baseUrl.trim(),
      apiKey: form.value.apiKey.trim(),
      model: form.value.model.trim(),
    })
    form.value.apiKey = ''
    enabled.value = state.enabled
    apiKeySet.value = state.apiKeySet
    saved.value = state.saved
    notice.value = '已保存。问数会使用这组大模型配置。'
  } catch (err) {
    error.value = err instanceof Error ? err.message : '保存失败'
  } finally {
    saving.value = false
  }
}

async function test() {
  testing.value = true
  error.value = ''
  notice.value = ''
  try {
    const result = await api.testLlmSettings({
      baseUrl: form.value.baseUrl.trim(),
      apiKey: form.value.apiKey.trim(),
      model: form.value.model.trim(),
    })
    if (result.ok) notice.value = result.message
    else error.value = result.message
  } catch (err) {
    error.value = err instanceof Error ? err.message : '测试失败'
  } finally {
    testing.value = false
  }
}

onMounted(() => {
  void load()
})
</script>

<template>
  <PageSpin :show="loading" class="semantic-llm page">
    <Teleport defer to="#workspace-actions">
      <n-button quaternary @click="router.push('/semantic/metrics')">返回指标列表</n-button>
      <n-button :loading="testing" @click="test">测试连接</n-button>
      <n-button type="primary" :loading="saving" @click="save">保存</n-button>
    </Teleport>
    <p v-if="error" class="banner">{{ error }}</p>
    <p v-if="notice" class="ok">{{ notice }}</p>
    <div class="list-head">
      <h1>大模型</h1>
      <p class="muted">填写 OpenAI 兼容接口的 Base URL、API Key 和模型名。保存后问数会使用这组配置。</p>
    </div>

    <section class="panel status">
      <div>
        <b>{{ enabled ? '已接入' : '未接入' }}</b>
        <span>{{ enabled ? `当前模型 ${form.model}` : '保存 Base URL 和 API Key 后即可接入' }}</span>
      </div>
      <div>
        <b>{{ apiKeySet ? '已保存' : '未填写' }}</b>
        <span>API Key</span>
      </div>
      <div>
        <b>{{ saved ? '页面配置' : '环境变量' }}</b>
        <span>配置来源</span>
      </div>
    </section>

    <section class="panel form">
      <label>Base URL
        <n-input v-model:value="form.baseUrl" placeholder="例如 https://api.deepseek.com" />
      </label>
      <label>API Key
        <n-input
          v-model:value="form.apiKey"
          type="password"
          show-password-on="click"
          :placeholder="apiKeySet ? '已保存，留空表示不修改' : '填入 API Key'"
        />
      </label>
      <label>模型名
        <n-input v-model:value="form.model" placeholder="例如 deepseek-chat" />
      </label>
    </section>
  </PageSpin>
</template>

<style scoped>
.semantic-llm.page { padding: 20px 24px 32px; overflow: auto; height: 100%; }
.list-head h1 { margin: 0 0 4px; font-size: 22px; }
.muted { color: #8491a5; font-size: 13px; }
.banner { color: #c2410c; margin: 0 0 12px; }
.ok { color: #0f766e; margin: 0 0 12px; }
.panel { background: #fff; border: 1px solid #e8edf5; border-radius: 12px; padding: 16px; margin-bottom: 16px; }
.status { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.status b { display: block; font-size: 20px; }
.status span { color: #8491a5; font-size: 12px; }
.form { display: grid; gap: 14px; max-width: 720px; }
.form label { display: block; font-size: 13px; color: #5c6b82; }
.form :deep(.n-input) { margin-top: 6px; }
@media (max-width: 980px) {
  .status { grid-template-columns: 1fr; }
}
</style>
