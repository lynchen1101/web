<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { NButton, NInput, NSelect, NSwitch } from 'naive-ui'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import PageSpin from '../components/PageSpin.vue'
import type { AskAnswer, SemanticCheck, SemanticDefinition, SemanticMetricDetail } from '../types'

const route = useRoute()
const router = useRouter()
const metricId = computed(() => String(route.params.id || ''))
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const detail = ref<SemanticMetricDetail | null>(null)
const tab = ref<'basic' | 'caliber' | 'examples' | 'trace'>('basic')
const aliasesText = ref('')
const checks = ref<SemanticCheck[]>([])
const preview = ref<AskAnswer | null>(null)
const previewing = ref('')

const definition = computed(() => detail.value?.definition)
const editable = computed(() => Boolean(detail.value?.editable || detail.value?.status === 'ready'))

function aliasesFromText() {
  return aliasesText.value.split(/[,，\n]/).map(item => item.trim()).filter(Boolean)
}

function fill(next: SemanticMetricDetail) {
  detail.value = next
  aliasesText.value = (next.definition.aliases || []).join('，')
  if (!next.definition.examples) next.definition.examples = []
  if (next.definition.compileSql == null) next.definition.compileSql = ''
  if (next.definition.latestPeriodSql == null) next.definition.latestPeriodSql = ''
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    fill(await api.getSemanticMetric(metricId.value))
  } catch (err) {
    error.value = err instanceof Error ? err.message : '加载失败'
  } finally {
    loading.value = false
  }
}

async function save() {
  if (!detail.value) return
  saving.value = true
  error.value = ''
  try {
    const payload: SemanticDefinition = {
      ...detail.value.definition,
      aliases: aliasesFromText(),
      sampleQuestions: detail.value.definition.examples.map(item => item.question),
    }
    fill(await api.saveSemanticMetric(metricId.value, payload))
  } catch (err) {
    error.value = err instanceof Error ? err.message : '保存失败'
  } finally {
    saving.value = false
  }
}

async function revise() {
  error.value = ''
  try {
    fill(await api.reviseSemanticMetric(metricId.value))
  } catch (err) {
    error.value = err instanceof Error ? err.message : '修订失败'
  }
}

async function validate() {
  error.value = ''
  try {
    if (editable.value) await save()
    const result = await api.validateSemanticMetric(metricId.value)
    checks.value = result.checks
    await load()
    if (!result.ok) error.value = '校验未通过，请按失败项修改后再提交。'
  } catch (err) {
    error.value = err instanceof Error ? err.message : '校验失败'
  }
}

async function publish() {
  error.value = ''
  try {
    const result = await api.publishSemanticMetric(metricId.value)
    await load()
    error.value = ''
    checks.value = [{ name: 'publish', ok: true, message: `已发布为 ${result.version}` }]
  } catch (err) {
    error.value = err instanceof Error ? err.message : '发布失败'
  }
}

async function remove() {
  if (!window.confirm('删除这条未发布草稿？')) return
  try {
    await api.deleteSemanticMetric(metricId.value)
    await router.push('/semantic/metrics')
  } catch (err) {
    error.value = err instanceof Error ? err.message : '删除失败'
  }
}

async function disableMetric() {
  if (!window.confirm('停用后，问数将不再使用该指标。系统会生成新的发布版本。')) return
  error.value = ''
  try {
    const result = await api.disableSemanticMetric(metricId.value)
    await load()
    checks.value = [{ name: 'disable', ok: true, message: `已停用，版本 ${result.version}` }]
  } catch (err) {
    error.value = err instanceof Error ? err.message : '停用失败'
  }
}

async function enableMetric() {
  error.value = ''
  try {
    fill(await api.enableSemanticMetric(metricId.value))
  } catch (err) {
    error.value = err instanceof Error ? err.message : '启用失败'
  }
}

function addExample() {
  if (!detail.value) return
  const index = detail.value.definition.examples.length + 1
  detail.value.definition.examples.push({
    id: `${metricId.value}.q${index}`,
    question: '',
    semanticQuery: { metric: metricId.value, time: { type: 'current_period' }, dimensions: [], filters: {} },
  })
}

async function compileExample(exampleId: string) {
  previewing.value = exampleId
  error.value = ''
  try {
    if (editable.value) await save()
    preview.value = await api.compileSemanticExample(metricId.value, exampleId)
  } catch (err) {
    error.value = err instanceof Error ? err.message : '试编译失败'
  } finally {
    previewing.value = ''
  }
}

async function previewExample(exampleId: string) {
  previewing.value = exampleId
  error.value = ''
  try {
    if (editable.value) await save()
    preview.value = await api.previewSemanticExample(metricId.value, exampleId)
  } catch (err) {
    error.value = err instanceof Error ? err.message : '试查询失败'
  } finally {
    previewing.value = ''
  }
}

onMounted(() => {
  void load()
})
</script>

<template>
  <PageSpin :show="loading" class="semantic-detail page">
    <Teleport defer to="#workspace-actions">
      <n-button quaternary @click="router.push('/semantic/metrics')">返回列表</n-button>
      <n-button v-if="detail?.status === 'published'" @click="revise">修订</n-button>
      <n-button v-if="detail?.status === 'published'" @click="disableMetric">停用</n-button>
      <n-button v-if="detail?.status === 'disabled'" type="primary" @click="enableMetric">启用为草稿</n-button>
      <n-button v-if="editable" :loading="saving" @click="save">保存草稿</n-button>
      <n-button v-if="detail?.status === 'draft' || detail?.status === 'ready'" @click="validate">提交校验</n-button>
      <n-button v-if="detail?.status === 'ready'" type="primary" @click="publish">发布</n-button>
      <n-button v-if="detail && !detail.everPublished && (detail.status === 'draft' || detail.status === 'disabled')" quaternary @click="remove">删除</n-button>
    </Teleport>

    <p v-if="error" class="banner">{{ error }}</p>
    <div v-if="detail && definition" class="layout">
      <section class="main">
        <header>
          <h1>{{ definition.title || metricId }}</h1>
          <p class="muted">{{ metricId }} · {{ detail.status }} · 发布版本 {{ detail.publishedVersion || '尚未发布' }}</p>
        </header>
        <div class="tabs">
          <button type="button" :class="{ current: tab === 'basic' }" @click="tab = 'basic'">基本信息</button>
          <button type="button" :class="{ current: tab === 'caliber' }" @click="tab = 'caliber'">口径</button>
          <button type="button" :class="{ current: tab === 'examples' }" @click="tab = 'examples'">查询样例</button>
          <button type="button" :class="{ current: tab === 'trace' }" @click="tab = 'trace'">追溯预览</button>
        </div>

        <div v-if="tab === 'basic'" class="form">
          <label>业务名 <n-input v-model:value="definition.title" :disabled="!editable" /></label>
          <label>领域 <n-input v-model:value="definition.domain" :disabled="!editable" /></label>
          <label>单位 <n-input v-model:value="definition.unit" :disabled="!editable" /></label>
          <label class="switch">认证口径 <n-switch v-model:value="definition.certified" :disabled="!editable" /></label>
          <label>来源报表 <n-input v-model:value="definition.reportName" :disabled="!editable" /></label>
          <label>Schema <n-input v-model:value="definition.schema" :disabled="!editable" /></label>
          <label>来源表 <n-input v-model:value="definition.table" :disabled="!editable" /></label>
          <label>别名 <n-input v-model:value="aliasesText" type="textarea" :rows="3" :disabled="!editable" /></label>
        </div>

        <div v-else-if="tab === 'caliber'" class="form">
          <label>公式 <n-input v-model:value="definition.formula" type="textarea" :rows="4" :disabled="!editable" /></label>
          <label>时间类型
            <n-select v-model:value="definition.periodKind" :disabled="!editable" :options="[
              { label: '计划期次', value: 'planning' },
              { label: '日期范围', value: 'date-range' },
              { label: '快照', value: 'snapshot' },
            ]" />
          </label>
          <label>编译策略
            <n-select v-model:value="definition.compileStrategy" :disabled="!editable" :options="[
              { label: 'SQL', value: 'sql' },
              { label: 'SQL 后计算', value: 'sql_then_compute' },
            ]" />
          </label>
          <label>编译 SQL 模板
            <n-input v-model:value="definition.compileSql" type="textarea" :rows="8" :disabled="!editable" placeholder="可选。填写后优先按模板编译，可用 :tenant_id、:period、:start_date、:end_date、:organization_code、:figure_code、:limit" />
          </label>
          <label>最新期次 SQL
            <n-input v-model:value="definition.latestPeriodSql" type="textarea" :rows="4" :disabled="!editable" placeholder="可选。需返回 period 列，例如 select max(period_code) as period from ..." />
          </label>
        </div>

        <div v-else-if="tab === 'examples'" class="examples">
          <article v-for="example in definition.examples" :key="example.id" class="example">
            <label>样例 ID <n-input v-model:value="example.id" :disabled="!editable" /></label>
            <label>标准问法 <n-input v-model:value="example.question" :disabled="!editable" /></label>
            <div class="example-actions">
              <n-button size="small" :loading="previewing === example.id" @click="compileExample(example.id)">试编译</n-button>
              <n-button size="small" :loading="previewing === example.id" @click="previewExample(example.id)">试查询</n-button>
            </div>
          </article>
          <n-button v-if="editable" @click="addExample">新增样例</n-button>
          <div v-if="preview" class="preview">
            <p>{{ preview.conclusion }}</p>
            <p class="muted">指标 {{ preview.metricId }} · 样例 {{ preview.exampleId }} · 版本 {{ preview.semanticVersion }}</p>
            <pre v-if="preview.sql">{{ preview.sql }}</pre>
            <p v-if="preview.rowCount != null" class="muted">返回 {{ preview.rowCount }} 行</p>
          </div>
        </div>

        <div v-else class="trace">
          <p>发布后，问数结果会回挂这些定义：</p>
          <ul>
            <li>指标 {{ definition.id }} / {{ definition.title }}</li>
            <li>口径：{{ definition.formula || '尚未填写' }}</li>
            <li>来源表：{{ definition.schema }}.{{ definition.table }}</li>
            <li>样例：{{ definition.examples.map(item => item.id).join('、') || '无' }}</li>
            <li>当前发布版本：{{ detail.publishedVersion || '尚未发布' }}</li>
          </ul>
        </div>
      </section>

      <aside>
        <h2>当前状态</h2>
        <p>{{ detail.status }}</p>
        <p class="muted">已发布指标需先修订，线上版本在新版本发布前保持不变。停用后问数立即不可见；重新启用会回到草稿，需再次校验发布。</p>
        <ul v-if="checks.length" class="checks">
          <li v-for="item in checks" :key="item.name" :class="{ bad: !item.ok }">
            {{ item.name }} · {{ item.ok ? '通过' : (item.message || '未通过') }}
          </li>
        </ul>
      </aside>
    </div>
  </PageSpin>
</template>

<style scoped>
.semantic-detail.page { padding: 20px 24px 32px; overflow: auto; height: 100%; }
.banner { color: #c2410c; margin: 0 0 12px; }
.layout { display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: 16px; }
.main, aside { background: #fff; border: 1px solid #e8edf5; border-radius: 12px; padding: 16px; }
h1 { margin: 0; font-size: 22px; }
.muted { color: #8491a5; font-size: 13px; }
.tabs { display: flex; gap: 8px; margin: 16px 0; }
.tabs button { border: 1px solid #e8edf5; background: #fff; border-radius: 999px; padding: 6px 12px; cursor: pointer; }
.tabs button.current { background: #3167f6; color: #fff; border-color: #3167f6; }
.form label, .example label { display: block; margin-bottom: 12px; font-size: 13px; color: #5c6b82; }
.form :deep(.n-input), .form :deep(.n-select), .example :deep(.n-input) { margin-top: 6px; }
.switch { display: flex; align-items: center; gap: 8px; }
.example { border: 1px solid #eef2f8; border-radius: 10px; padding: 12px; margin-bottom: 12px; }
.example-actions { display: flex; gap: 8px; }
.preview { margin-top: 16px; }
.preview pre { padding: 10px; overflow: auto; background: #0f172a; color: #e2e8f0; border-radius: 8px; font-size: 12px; }
.checks { padding-left: 18px; }
.checks .bad { color: #c2410c; }
@media (max-width: 980px) { .layout { grid-template-columns: 1fr; } }
</style>
