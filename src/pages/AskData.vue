<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api'
import { downloadAskCsv, inferAskChart, type AskChartKind } from '../askChart'
import { renderAskMarkdown } from '../askMarkdown'
import AskChart from '../components/AskChart.vue'
import type {
  AskAnswer,
  AskCandidateTable,
  AskClarification,
  AskConversationSummary,
  AskFavorite,
  AskHistoryItem,
  AskMetric,
} from '../types'

type ChatItem = {
  id?: string
  role: 'user' | 'assistant'
  text: string
  answer?: AskAnswer
  error?: string
  pendingQuestion?: string
  feedback?: 'up' | 'down' | null
  chartKind?: AskChartKind
}

const router = useRouter()
const catalog = ref<{ metrics: AskMetric[]; description?: string; semanticVersion?: string; version?: string; defaultTenant?: string; defaultDatasourceId?: number }>({ metrics: [] })
const question = ref('')
const loading = ref(false)
const progress = ref('正在锁定数据源、租户和语义版本')
const currentStage = ref('connect')
const pipeline = [
  { id: 'connect', label: '连接' },
  { id: 'understand', label: '理解' },
  { id: 'plan', label: '规划' },
  { id: 'execute', label: '执行' },
  { id: 'review', label: '复核' },
  { id: 'reuse', label: '复用' },
]
const stageAlias: Record<string, string> = {
  match: 'understand',
  docs: 'understand',
  link: 'understand',
  query: 'execute',
  explore: 'execute',
  confirm: 'review',
  clarify: 'review',
}
const messages = ref<ChatItem[]>([])
const listEl = ref<HTMLElement | null>(null)
const conversationId = ref(sessionStorage.getItem('report-studio:ask-conversation') || newConversationId())
const conversations = ref<AskConversationSummary[]>([])
const favorites = ref<AskFavorite[]>([])

const samples = computed(() =>
  catalog.value.metrics.flatMap(metric => metric.sampleQuestions || []).slice(0, 8),
)
const defaultScope = computed(() => {
  const parts: string[] = []
  if (catalog.value.defaultDatasourceId) parts.push(`数据源 #${catalog.value.defaultDatasourceId}`)
  if (catalog.value.defaultTenant) parts.push(`租户 ${catalog.value.defaultTenant}`)
  return parts.length ? parts.join(' · ') : '服务端默认范围'
})

onMounted(async () => {
  sessionStorage.setItem('report-studio:ask-conversation', conversationId.value)
  try {
    catalog.value = await api.askCatalog()
  } catch (error) {
    messages.value.push({
      role: 'assistant',
      text: error instanceof Error ? error.message : '语义层加载失败',
      error: 'catalog',
    })
  }
  await refreshSideLists()
  await restoreConversation(conversationId.value)
})

function newConversationId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

async function refreshSideLists() {
  try {
    conversations.value = await api.listAskConversations()
    favorites.value = await api.listAskFavorites()
  } catch {
    conversations.value = []
    favorites.value = []
  }
}

async function restoreConversation(id: string) {
  try {
    const detail = await api.getAskConversation(id)
    conversationId.value = detail.id
    sessionStorage.setItem('report-studio:ask-conversation', detail.id)
    messages.value = detail.messages.map(item => ({
      id: item.id,
      role: item.role,
      text: item.text,
      answer: item.answer,
      error: item.error,
      pendingQuestion: item.pendingQuestion || (item.answer?.needsSqlConfirm || item.answer?.needsClarification ? item.answer.question : undefined),
      feedback: item.feedback,
      chartKind: inferAskChart(item.answer?.columns, item.answer?.rows, item.answer?.question || item.text)?.kind,
    }))
  } catch {
    messages.value = []
  }
}

function resetConversation() {
  conversationId.value = newConversationId()
  sessionStorage.setItem('report-studio:ask-conversation', conversationId.value)
  messages.value = []
  question.value = ''
}

async function openConversation(id: string) {
  if (loading.value) return
  await restoreConversation(id)
  await scrollBottom()
}

async function removeConversation(id: string) {
  await api.deleteAskConversation(id)
  if (conversationId.value === id) resetConversation()
  await refreshSideLists()
}

function historyPayload(): AskHistoryItem[] {
  return messages.value
    .filter(item => !item.error)
    .map(item => ({
      role: item.role,
      text: item.text,
      metricId: item.answer?.metricId || item.answer?.metric?.id,
      period: item.answer?.period,
      sql: item.answer?.sql,
      table: tableOf(item.answer),
      certified: item.answer?.certified,
    }))
}

function tableOf(answer?: AskAnswer) {
  if (answer?.selectedTable?.schema && answer.selectedTable.name) {
    return `${answer.selectedTable.schema}.${answer.selectedTable.name}`
  }
  const matched = answer?.sql?.match(/\bfrom\s+([A-Za-z_][\w]*\.[A-Za-z_][\w]*)/i)
  return matched?.[1]
}

function candidateTitle(candidate: AskCandidateTable) {
  if (candidate.schema && candidate.name) return `${candidate.schema}.${candidate.name}`
  return candidate.name || candidate.schema || ''
}

function candidateSubtitle(candidate: AskCandidateTable) {
  const columns = (candidate.matchedColumns || [])
    .map(column => column.name)
    .filter((name): name is string => Boolean(name))
    .slice(0, 3)
  if (candidate.comment && columns.length) return `${candidate.comment} · ${columns.join('、')}`
  if (columns.length) return `匹配字段 ${columns.join('、')}`
  return candidate.comment || ''
}

async function chooseTable(item: ChatItem, candidate: AskCandidateTable) {
  const schema = candidate.schema
  const name = candidate.name
  if (!schema || !name) return
  const title = `${schema}.${name}`
  await ask(
    title,
    { type: 'table', id: title, title, subtitle: candidateSubtitle(candidate), schema, name },
    item.answer?.question || item.pendingQuestion || item.text,
  )
}

async function ask(text?: string, clarification?: AskClarification, pendingQuestion?: string) {
  const q = (pendingQuestion ?? text ?? question.value).trim()
  if (!q || loading.value) return
  if (!clarification) question.value = ''
  messages.value.push({ role: 'user', text: clarification ? `选择：${clarification.title}` : q })
  loading.value = true
  currentStage.value = 'connect'
  progress.value = '正在锁定数据源、租户和语义版本'
  await scrollBottom()
  try {
    const answer = await api.askDataStream(
      {
        question: q,
        conversationId: conversationId.value,
        history: historyPayload().slice(0, -1),
        clarification: clarification
          ? { type: clarification.type, id: clarification.id, schema: clarification.schema, name: clarification.name }
          : undefined,
      },
      stage => {
        currentStage.value = stageAlias[stage.stage] || stage.stage || currentStage.value
        progress.value = stage.message || progress.value
      },
    )
    if (answer.conversationId) {
      conversationId.value = answer.conversationId
      sessionStorage.setItem('report-studio:ask-conversation', conversationId.value)
    }
    messages.value.push({
      id: answer.assistantMessageId,
      role: 'assistant',
      text: answer.conclusion,
      answer,
      pendingQuestion: answer.needsClarification || answer.needsSqlConfirm ? q : undefined,
      chartKind: inferAskChart(answer.columns, answer.rows, q)?.kind,
    })
    await refreshSideLists()
  } catch (error) {
    messages.value.push({
      role: 'assistant',
      text: error instanceof Error ? error.message : '问数失败',
      error: 'ask',
    })
  } finally {
    loading.value = false
    await scrollBottom()
  }
}

async function choose(item: ChatItem, option: AskClarification) {
  await ask(option.title, option, item.pendingQuestion || item.answer?.question)
}

async function confirmSql(item: ChatItem) {
  const pending = item.pendingQuestion || item.answer?.question
  const sql = item.answer?.sql
  if (!pending || !sql || loading.value) return
  if (item.answer) item.answer.needsSqlConfirm = false
  messages.value.push({ role: 'user', text: '确认执行探索 SQL' })
  loading.value = true
  currentStage.value = 'execute'
  progress.value = '正在执行已确认的探索 SQL'
  await scrollBottom()
  try {
    const answer = await api.askDataStream(
      {
        question: pending,
        conversationId: conversationId.value,
        history: historyPayload().slice(0, -1),
        confirmSql: true,
        sql,
        previewId: item.answer?.previewId,
        semanticVersion: item.answer?.semanticVersion,
      },
      stage => {
        currentStage.value = stageAlias[stage.stage] || stage.stage || currentStage.value
        progress.value = stage.message || progress.value
      },
    )
    if (answer.conversationId) {
      conversationId.value = answer.conversationId
      sessionStorage.setItem('report-studio:ask-conversation', conversationId.value)
    }
    messages.value.push({
      id: answer.assistantMessageId,
      role: 'assistant',
      text: answer.conclusion,
      answer,
      chartKind: inferAskChart(answer.columns, answer.rows, pending)?.kind,
    })
    await refreshSideLists()
  } catch (error) {
    messages.value.push({
      role: 'assistant',
      text: error instanceof Error ? error.message : '问数失败',
      error: 'ask',
    })
  } finally {
    loading.value = false
    await scrollBottom()
  }
}

function cancelSql(item: ChatItem) {
  if (item.answer) item.answer.needsSqlConfirm = false
}

function showSqlConfirm(item: ChatItem, index: number) {
  if (!item.answer?.needsSqlConfirm || !item.answer.sql) return false
  return !messages.value.slice(index + 1).some(next => next.answer?.sql === item.answer?.sql && (next.answer?.rows?.length || 0) > 0)
}

async function feedback(item: ChatItem, value: 'up' | 'down') {
  if (!item.id) return
  const next = item.feedback === value ? '' : value
  const saved = await api.saveAskFeedback(item.id, { feedback: next })
  item.feedback = (saved.feedback as 'up' | 'down' | null) || null
}

async function favoriteQuestion(text: string) {
  await api.addAskFavorite(text)
  await refreshSideLists()
}

async function removeFavorite(id: string) {
  await api.deleteAskFavorite(id)
  await refreshSideLists()
}

function exportAnswer(answer?: AskAnswer) {
  if (!answer?.columns?.length || !answer.rows?.length) return
  downloadAskCsv(`${answer.metricId || answer.queryId || 'ask-result'}.csv`, answer.columns, answer.rows)
}

function chartModel(item: ChatItem) {
  return inferAskChart(item.answer?.columns, item.answer?.rows, item.answer?.question || item.text)
}

async function scrollBottom() {
  await nextTick()
  listEl.value?.scrollTo({ top: listEl.value.scrollHeight, behavior: 'smooth' })
}

function cell(value: unknown) {
  if (value == null || value === '') return '—'
  return String(value)
}

function stageIndex(id: string) {
  return pipeline.findIndex(item => item.id === id)
}
</script>

<template>
  <div class="ask-page">
    <aside class="ask-history">
      <div class="ask-history-head">
        <h2>历史会话</h2>
        <button type="button" @click="router.push('/ask/eval')">回归评测</button>
      </div>
      <button
        v-for="item in conversations"
        :key="item.id"
        type="button"
        class="ask-history-item"
        :class="{ active: item.id === conversationId }"
        @click="openConversation(item.id)"
      >
        <b>{{ item.title }}</b>
        <small>{{ item.updatedAt }}</small>
        <span @click.stop="removeConversation(item.id)">删除</span>
      </button>
      <h2>收藏问法</h2>
      <button
        v-for="item in favorites"
        :key="item.id"
        type="button"
        class="ask-history-item"
        @click="ask(item.question)"
      >
        <b>{{ item.question }}</b>
        <span @click.stop="removeFavorite(item.id)">删除</span>
      </button>
    </aside>
    <section class="ask-main">
      <header class="ask-head">
        <div>
          <h1>智能问数</h1>
          <p>用业务语言提问。能对上已发布口径时按指标查询；对不上时按数据源元数据生成只读 SQL。当前版本 {{ catalog.semanticVersion || catalog.version || '—' }}</p>
        </div>
        <div class="ask-scope">
          <span class="ask-scope-note" title="数据源和租户由服务端默认配置决定">默认范围：{{ defaultScope }}</span>
          <button type="button" class="ask-reset" @click="resetConversation">新会话</button>
        </div>
      </header>
      <div v-if="!messages.length" class="ask-empty">
        <strong>可以直接问这些业务问题</strong>
        <div class="ask-samples">
          <button v-for="item in samples" :key="item" type="button" @click="ask(item)">{{ item }}</button>
        </div>
      </div>
      <div ref="listEl" class="ask-thread">
        <article v-for="(item, index) in messages" :key="item.id || index" class="ask-msg" :class="item.role">
          <div class="ask-bubble">
            <div v-if="item.role === 'assistant'" class="ask-md" v-html="renderAskMarkdown(item.text)"></div>
            <p v-else>{{ item.text }}</p>
            <div v-if="item.answer?.relatedDocuments?.length" class="ask-docs">
              <b>相关文档</b>
              <p v-for="doc in item.answer.relatedDocuments" :key="doc.id">{{ doc.title }}{{ doc.snippet ? '：' + doc.snippet : '' }}</p>
            </div>
            <div v-if="item.answer?.sqlExamples?.length" class="ask-docs">
              <b>已确认样例</b>
              <p v-for="example in item.answer.sqlExamples" :key="example.id || example.question">{{ example.question }}</p>
            </div>
            <details v-if="item.answer?.toolErrors?.length" class="ask-sql">
              <summary>工具调用诊断（{{ item.answer.toolErrors.length }}）</summary>
              <ul class="ask-caveats">
                <li v-for="(error, errorIndex) in item.answer.toolErrors" :key="error.code + errorIndex">
                  {{ error.tool }} · {{ error.code }} · {{ error.message }}
                </li>
              </ul>
            </details>
            <div v-if="showSqlConfirm(item, index)" class="ask-confirm">
              <p>已生成探索性只读 SQL，确认后才会查询。</p>
              <pre>{{ item.answer?.sql }}</pre>
              <div class="ask-actions">
                <button type="button" @click="confirmSql(item)">确认执行</button>
                <button type="button" @click="cancelSql(item)">取消</button>
              </div>
            </div>
            <div
              v-if="item.answer?.needsClarification && (item.answer.clarifications?.length || item.answer.missingFields?.length)"
              class="ask-clarify"
            >
              <p v-if="item.answer.missingFields?.length">
                请补充：{{ item.answer.missingFields.join('、') }}
              </p>
              <button
                v-for="option in item.answer.clarifications || []"
                :key="option.type + option.id"
                type="button"
                @click="choose(item, option)"
              >
                <b>{{ option.title }}</b>
                <small v-if="option.subtitle">{{ option.subtitle }}</small>
              </button>
            </div>
            <div
              v-if="item.answer?.candidates?.length && !item.answer?.clarifications?.length"
              class="ask-clarify"
            >
              <p>候选表，可直接选择后继续查询：</p>
              <button
                v-for="(candidate, candidateIndex) in item.answer.candidates"
                :key="candidateTitle(candidate) + candidateIndex"
                v-show="candidateTitle(candidate)"
                type="button"
                @click="chooseTable(item, candidate)"
              >
                <b>{{ candidateTitle(candidate) }}</b>
                <small v-if="candidateSubtitle(candidate)">{{ candidateSubtitle(candidate) }}</small>
              </button>
            </div>
            <template v-if="(item.answer?.matched || item.answer?.sql) && !showSqlConfirm(item, index) && !item.answer?.fromDocuments">
              <dl class="ask-meta">
                <div><dt>指标</dt><dd>{{ item.answer.metric?.title || '探索性查询' }} · {{ item.answer.certified ? '已认证' : '探索性' }}</dd></div>
                <div><dt>口径</dt><dd>{{ item.answer.formula || '按数据源元数据生成只读 SQL' }}</dd></div>
                <div><dt>期次 / 租户</dt><dd>{{ item.answer.period || '按日期范围' }} / {{ item.answer.tenantId }}</dd></div>
                <div><dt>语义版本</dt><dd>{{ item.answer.semanticVersion || '—' }} / {{ item.answer.metricId || item.answer.metric?.id || 'explore' }}{{ item.answer.exampleId ? ' · ' + item.answer.exampleId : '' }}</dd></div>
                <div><dt>queryId</dt><dd>{{ item.answer.queryId }}</dd></div>
                <div v-if="item.answer.requestId"><dt>requestId</dt><dd>{{ item.answer.requestId }}</dd></div>
              </dl>
              <div v-if="chartModel(item)" class="ask-chart-bar">
                <button type="button" :class="{ active: item.chartKind === 'bar' }" @click="item.chartKind = 'bar'">柱状图</button>
                <button type="button" :class="{ active: item.chartKind === 'line' }" @click="item.chartKind = 'line'">折线图</button>
                <button type="button" :class="{ active: item.chartKind === 'pie' }" @click="item.chartKind = 'pie'">占比图</button>
              </div>
              <AskChart v-if="chartModel(item) && item.chartKind" :model="chartModel(item)!" :kind="item.chartKind" />
              <div v-if="item.answer.rows?.length" class="ask-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th v-for="col in item.answer.columns" :key="col">{{ col }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(row, rowIndex) in item.answer.rows.slice(0, 50)" :key="rowIndex">
                      <td v-for="col in item.answer.columns" :key="col">{{ cell(row[col]) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div class="ask-actions">
                <button v-if="item.answer.rows?.length" type="button" @click="exportAnswer(item.answer)">导出 CSV</button>
                <button type="button" @click="favoriteQuestion(item.answer.question)">收藏问法</button>
                <button type="button" :class="{ active: item.feedback === 'up' }" @click="feedback(item, 'up')">有用</button>
                <button type="button" :class="{ active: item.feedback === 'down' }" @click="feedback(item, 'down')">无用</button>
              </div>
              <p v-if="item.answer.truncated" class="ask-note">结果已截断，仅展示返回行。</p>
              <ul v-if="item.answer.caveats?.length" class="ask-caveats">
                <li v-for="caveat in item.answer.caveats" :key="caveat">{{ caveat }}</li>
              </ul>
              <details v-if="item.answer.sql" class="ask-sql">
                <summary>查看生成的 SQL</summary>
                <pre>{{ item.answer.sql }}</pre>
              </details>
            </template>
            <div v-else-if="item.answer?.suggestions?.length && !item.answer.needsClarification" class="ask-samples">
              <button
                v-for="metric in item.answer.suggestions"
                :key="metric.id"
                type="button"
                @click="ask(metric.sampleQuestions?.[0] || metric.title)"
              >
                {{ metric.title }}
              </button>
            </div>
          </div>
        </article>
        <div v-if="loading" class="ask-progress">
          <ol class="ask-pipeline">
            <li
              v-for="item in pipeline"
              :key="item.id"
              :class="{ active: item.id === currentStage, done: stageIndex(item.id) < stageIndex(currentStage) }"
            >
              {{ item.label }}
            </li>
          </ol>
          <p class="ask-loading">{{ progress }}</p>
        </div>
      </div>
      <form class="ask-composer" @submit.prevent="ask()">
        <input v-model="question" maxlength="200" placeholder="例如：本期物料计划准确率是多少？也可以继续追问“按组织拆开”" />
        <button type="submit" :disabled="loading || !question.trim()">提问</button>
      </form>
    </section>
    <aside class="ask-side">
      <h2>已发布指标</h2>
      <p>{{ catalog.description || '先匹配指标口径；未覆盖的问题再按元数据查询。' }} 版本 {{ catalog.semanticVersion || catalog.version || '—' }}</p>
      <button
        v-for="metric in catalog.metrics"
        :key="metric.id"
        type="button"
        class="ask-metric"
        @click="ask(metric.sampleQuestions?.[0] || metric.title)"
      >
        <b>{{ metric.title }}</b>
        <small>{{ metric.domain }} · {{ metric.certified ? '认证口径' : '探索口径' }}</small>
        <span>{{ metric.formula }}</span>
      </button>
    </aside>
  </div>
</template>

<style scoped>
.ask-page { display:grid; grid-template-columns:240px minmax(0,1fr) 280px; height:100%; min-height:0; background:var(--color-background); }
.ask-history, .ask-side { overflow:auto; padding:20px 16px; background:#fff; }
.ask-history { border-right:1px solid var(--color-border); }
.ask-side { border-left:1px solid var(--color-border); }
.ask-history-head { display:flex; justify-content:space-between; gap:8px; align-items:center; }
.ask-history h2, .ask-side h2 { margin:16px 0 8px; font-size:16px; }
.ask-history-head h2 { margin:0; }
.ask-history-item { display:flex; flex-direction:column; gap:4px; width:100%; margin-top:8px; padding:10px; border:1px solid var(--color-border); border-radius:10px; background:#fff; text-align:left; cursor:pointer; }
.ask-history-item.active { border-color:var(--color-primary); }
.ask-history-item small, .ask-history-item span { color:var(--color-muted-foreground); font-size:12px; }
.ask-main { display:flex; flex-direction:column; min-width:0; min-height:0; padding:20px 24px 16px; }
.ask-head { display:flex; justify-content:space-between; gap:12px; align-items:flex-start; }
.ask-head h1 { margin:0; font-size:22px; color:var(--color-heading); }
.ask-head p, .ask-side p { margin:6px 0 0; color:var(--color-muted-foreground); }
.ask-reset, .ask-history-head button, .ask-chart-bar button, .ask-actions button { height:32px; padding:0 12px; border:1px solid var(--color-border); border-radius:8px; background:#fff; cursor:pointer; }
.ask-scope { display:flex; flex-wrap:wrap; gap:8px; align-items:center; justify-content:flex-end; }
.ask-scope-note { font-size:12px; color:var(--color-muted-foreground); }
.ask-docs, .ask-confirm { margin-top:12px; }
.ask-docs p, .ask-confirm p { margin:6px 0 0; color:var(--color-muted-foreground); }
.ask-confirm pre { margin:8px 0 0; padding:10px; overflow:auto; background:#0f172a; color:#e2e8f0; border-radius:8px; font-size:12px; }
.ask-empty { margin-top:18px; padding:16px; background:var(--color-card); border:1px solid var(--color-border); border-radius:12px; }
.ask-samples { display:flex; flex-wrap:wrap; gap:8px; margin-top:12px; }
.ask-samples button, .ask-metric, .ask-composer button, .ask-clarify button { border:1px solid var(--color-border); background:#fff; color:var(--color-foreground); cursor:pointer; }
.ask-samples button { padding:7px 10px; border-radius:999px; }
.ask-thread { flex:1; min-height:0; overflow:auto; margin:16px 0; display:flex; flex-direction:column; gap:12px; }
.ask-msg { display:flex; }
.ask-msg.user { justify-content:flex-end; }
.ask-bubble { max-width:min(860px, 100%); padding:12px 14px; border-radius:12px; background:#fff; border:1px solid var(--color-border); }
.ask-msg.user .ask-bubble { background:#3568ef; color:#fff; border-color:#3568ef; }
.ask-bubble p { margin:0; white-space:pre-wrap; }
.ask-md :deep(p) { margin:0 0 8px; }
.ask-md :deep(p:last-child) { margin-bottom:0; }
.ask-md :deep(ul), .ask-md :deep(ol) { margin:8px 0; padding-left:18px; }
.ask-md :deep(code) { font-family:var(--font-mono); font-size:12px; background:var(--color-muted); padding:1px 4px; border-radius:4px; }
.ask-md :deep(pre) { margin:8px 0 0; padding:10px; overflow:auto; background:#0f172a; color:#e2e8f0; border-radius:8px; }
.ask-md :deep(pre code) { background:transparent; color:inherit; padding:0; }
.ask-md :deep(table) { width:100%; border-collapse:collapse; margin-top:8px; font-size:12px; }
.ask-md :deep(th), .ask-md :deep(td) { padding:6px 8px; border-bottom:1px solid var(--color-border); text-align:left; }
.ask-clarify { display:grid; gap:8px; margin-top:12px; }
.ask-clarify p { margin:0; color:var(--color-muted-foreground); font-size:12px; }
.ask-clarify button { display:flex; flex-direction:column; gap:4px; padding:10px; border-radius:10px; text-align:left; }
.ask-clarify small { color:var(--color-muted-foreground); }
.ask-meta { display:grid; gap:6px; margin:12px 0 0; }
.ask-meta div { display:grid; grid-template-columns:88px 1fr; gap:8px; }
.ask-meta dt { color:var(--color-muted-foreground); }
.ask-meta dd { margin:0; }
.ask-chart-bar, .ask-actions { display:flex; flex-wrap:wrap; gap:8px; margin-top:12px; }
.ask-chart-bar button.active, .ask-actions button.active { border-color:var(--color-primary); color:var(--color-primary); }
.ask-table-wrap { margin-top:12px; overflow:auto; max-height:280px; border:1px solid var(--color-border); border-radius:8px; }
table { width:100%; border-collapse:collapse; font-size:12px; }
th, td { padding:7px 8px; border-bottom:1px solid var(--color-border); text-align:left; white-space:nowrap; }
th { background:var(--color-muted); }
.ask-caveats, .ask-note { margin:10px 0 0; color:var(--color-muted-foreground); }
.ask-sql { margin-top:10px; }
.ask-sql pre { margin:8px 0 0; padding:10px; overflow:auto; background:#0f172a; color:#e2e8f0; border-radius:8px; font-family:var(--font-mono); font-size:12px; }
.ask-progress { display:flex; flex-direction:column; gap:8px; }
.ask-pipeline { display:flex; flex-wrap:wrap; gap:6px; margin:0; padding:0; list-style:none; }
.ask-pipeline li { padding:4px 8px; border:1px solid var(--color-border); border-radius:999px; color:var(--color-muted-foreground); font-size:12px; }
.ask-pipeline li.done { border-color:var(--color-primary); color:var(--color-primary); }
.ask-pipeline li.active { background:var(--color-primary); border-color:var(--color-primary); color:#fff; }
.ask-loading { color:var(--color-muted-foreground); margin:0; }
.ask-composer { display:flex; gap:8px; }
.ask-composer input { flex:1; height:40px; padding:0 12px; border:1px solid var(--color-border-strong); border-radius:8px; }
.ask-composer button { height:40px; padding:0 16px; border:0; border-radius:8px; background:var(--color-primary); color:#fff; }
.ask-composer button:disabled { opacity:.5; cursor:not-allowed; }
.ask-metric { display:flex; flex-direction:column; gap:4px; width:100%; margin-top:10px; padding:10px; border-radius:10px; text-align:left; }
.ask-metric small, .ask-metric span { color:var(--color-muted-foreground); }
.ask-metric span { font-size:12px; line-height:1.45; }
@media (max-width: 1200px) {
  .ask-page { grid-template-columns:minmax(0,1fr) 280px; }
  .ask-history { display:none; }
}
@media (max-width: 980px) {
  .ask-page { grid-template-columns:1fr; }
  .ask-side { display:none; }
}
</style>
