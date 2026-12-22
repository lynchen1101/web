<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { api } from '../api'

type MetricCard = {
  id: string
  title: string
  domain: string
  certified: boolean
  formula: string
  reportName?: string
  table?: string
  sampleQuestions?: string[]
}

type AskAnswer = {
  queryId: string
  question: string
  matched: boolean
  conclusion: string
  formula?: string
  period?: string
  tenantId?: string
  certified?: boolean
  caveats?: string[]
  sql?: string
  columns?: string[]
  rows?: Record<string, unknown>[]
  rowCount?: number
  truncated?: boolean
  llmEnabled?: boolean
  metric?: MetricCard
  suggestions?: MetricCard[]
}

type ChatItem = {
  role: 'user' | 'assistant'
  text: string
  answer?: AskAnswer
  error?: string
}

const catalog = ref<{ metrics: MetricCard[]; description?: string }>({ metrics: [] })
const question = ref('')
const loading = ref(false)
const messages = ref<ChatItem[]>([])
const listEl = ref<HTMLElement | null>(null)

const samples = computed(() =>
  catalog.value.metrics.flatMap(metric => metric.sampleQuestions || []).slice(0, 8),
)

onMounted(async () => {
  try {
    catalog.value = await api.askCatalog()
  } catch (error) {
    messages.value.push({
      role: 'assistant',
      text: error instanceof Error ? error.message : '语义层加载失败',
      error: 'catalog',
    })
  }
})

async function ask(text?: string) {
  const q = (text ?? question.value).trim()
  if (!q || loading.value) return
  question.value = ''
  messages.value.push({ role: 'user', text: q })
  loading.value = true
  await scrollBottom()
  try {
    const answer = await api.askData(q)
    messages.value.push({ role: 'assistant', text: answer.conclusion, answer })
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

async function scrollBottom() {
  await nextTick()
  listEl.value?.scrollTo({ top: listEl.value.scrollHeight, behavior: 'smooth' })
}

function cell(value: unknown) {
  if (value == null || value === '') return '—'
  return String(value)
}
</script>

<template>
  <div class="ask-page">
    <section class="ask-main">
      <header class="ask-head">
        <div>
          <h1>智能问数</h1>
          <p>用业务语言提问，系统按语义层口径生成只读 SQL，并返回可追溯结果。</p>
        </div>
      </header>
      <div v-if="!messages.length" class="ask-empty">
        <strong>可以直接问这些业务问题</strong>
        <div class="ask-samples">
          <button v-for="item in samples" :key="item" type="button" @click="ask(item)">{{ item }}</button>
        </div>
      </div>
      <div ref="listEl" class="ask-thread">
        <article v-for="(item, index) in messages" :key="index" class="ask-msg" :class="item.role">
          <div class="ask-bubble">
            <p>{{ item.text }}</p>
            <template v-if="item.answer?.matched">
              <dl class="ask-meta">
                <div><dt>指标</dt><dd>{{ item.answer.metric?.title }} · {{ item.answer.certified ? '已认证' : '探索性' }}</dd></div>
                <div><dt>口径</dt><dd>{{ item.answer.formula }}</dd></div>
                <div><dt>期次 / 租户</dt><dd>{{ item.answer.period || '按日期范围' }} / {{ item.answer.tenantId }}</dd></div>
                <div><dt>queryId</dt><dd>{{ item.answer.queryId }}</dd></div>
              </dl>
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
              <p v-if="item.answer.truncated" class="ask-note">结果已截断，仅展示返回行。</p>
              <ul v-if="item.answer.caveats?.length" class="ask-caveats">
                <li v-for="caveat in item.answer.caveats" :key="caveat">{{ caveat }}</li>
              </ul>
              <details v-if="item.answer.sql" class="ask-sql">
                <summary>查看生成的 SQL</summary>
                <pre>{{ item.answer.sql }}</pre>
              </details>
            </template>
            <div v-else-if="item.answer?.suggestions?.length" class="ask-samples">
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
        <p v-if="loading" class="ask-loading">正在按口径生成 SQL 并查询…</p>
      </div>
      <form class="ask-composer" @submit.prevent="ask()">
        <input v-model="question" maxlength="200" placeholder="例如：本期物料计划准确率是多少？" />
        <button type="submit" :disabled="loading || !question.trim()">提问</button>
      </form>
    </section>
    <aside class="ask-side">
      <h2>语义层指标</h2>
      <p>{{ catalog.description || '先匹配指标口径，再生成 SQL。' }}</p>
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
.ask-page { display:grid; grid-template-columns:minmax(0,1fr) 320px; height:100%; min-height:0; background:var(--color-background); }
.ask-main { display:flex; flex-direction:column; min-width:0; min-height:0; padding:20px 24px 16px; }
.ask-head h1 { margin:0; font-size:22px; color:var(--color-heading); }
.ask-head p, .ask-side p { margin:6px 0 0; color:var(--color-muted-foreground); }
.ask-empty { margin-top:18px; padding:16px; background:var(--color-card); border:1px solid var(--color-border); border-radius:12px; }
.ask-samples { display:flex; flex-wrap:wrap; gap:8px; margin-top:12px; }
.ask-samples button, .ask-metric, .ask-composer button { border:1px solid var(--color-border); background:#fff; color:var(--color-foreground); cursor:pointer; }
.ask-samples button { padding:7px 10px; border-radius:999px; }
.ask-thread { flex:1; min-height:0; overflow:auto; margin:16px 0; display:flex; flex-direction:column; gap:12px; }
.ask-msg { display:flex; }
.ask-msg.user { justify-content:flex-end; }
.ask-bubble { max-width:min(860px, 100%); padding:12px 14px; border-radius:12px; background:#fff; border:1px solid var(--color-border); }
.ask-msg.user .ask-bubble { background:#3568ef; color:#fff; border-color:#3568ef; }
.ask-bubble p { margin:0; white-space:pre-wrap; }
.ask-meta { display:grid; gap:6px; margin:12px 0 0; }
.ask-meta div { display:grid; grid-template-columns:88px 1fr; gap:8px; }
.ask-meta dt { color:var(--color-muted-foreground); }
.ask-meta dd { margin:0; }
.ask-table-wrap { margin-top:12px; overflow:auto; max-height:280px; border:1px solid var(--color-border); border-radius:8px; }
table { width:100%; border-collapse:collapse; font-size:12px; }
th, td { padding:7px 8px; border-bottom:1px solid var(--color-border); text-align:left; white-space:nowrap; }
th { background:var(--color-muted); }
.ask-caveats, .ask-note { margin:10px 0 0; color:var(--color-muted-foreground); }
.ask-sql { margin-top:10px; }
.ask-sql pre { margin:8px 0 0; padding:10px; overflow:auto; background:#0f172a; color:#e2e8f0; border-radius:8px; font-family:var(--font-mono); font-size:12px; }
.ask-loading { color:var(--color-muted-foreground); }
.ask-composer { display:flex; gap:8px; }
.ask-composer input { flex:1; height:40px; padding:0 12px; border:1px solid var(--color-border-strong); border-radius:8px; }
.ask-composer button { height:40px; padding:0 16px; border:0; border-radius:8px; background:var(--color-primary); color:#fff; }
.ask-composer button:disabled { opacity:.5; cursor:not-allowed; }
.ask-side { overflow:auto; padding:20px 16px; border-left:1px solid var(--color-border); background:#fff; }
.ask-side h2 { margin:0; font-size:16px; }
.ask-metric { display:flex; flex-direction:column; gap:4px; width:100%; margin-top:10px; padding:10px; border-radius:10px; text-align:left; }
.ask-metric small, .ask-metric span { color:var(--color-muted-foreground); }
.ask-metric span { font-size:12px; line-height:1.45; }
@media (max-width: 980px) {
  .ask-page { grid-template-columns:1fr; }
  .ask-side { display:none; }
}
</style>
