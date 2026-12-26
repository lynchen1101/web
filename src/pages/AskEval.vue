<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api'
import type { AskEvalCase, AskEvalRun } from '../types'

const router = useRouter()
const cases = ref<AskEvalCase[]>([])
const runs = ref<AskEvalRun[]>([])
const current = ref<AskEvalRun | null>(null)
const loading = ref(false)
const running = ref(false)
const error = ref('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    cases.value = await api.listAskEvalCases()
    runs.value = await api.listAskEvalRuns()
    if (runs.value[0]) current.value = await api.getAskEvalRun(runs.value[0].id)
  } catch (err) {
    error.value = err instanceof Error ? err.message : '评测数据加载失败'
  } finally {
    loading.value = false
  }
}

async function run() {
  running.value = true
  error.value = ''
  try {
    const started = await api.startAskEval()
    current.value = started
    for (let i = 0; i < 300; i += 1) {
      await new Promise(resolve => setTimeout(resolve, 1000))
      const state = await api.getAskEvalRun(started.id)
      current.value = state
      if (state.finishedAt) break
    }
    runs.value = await api.listAskEvalRuns()
    if (current.value && !current.value.finishedAt) {
      error.value = '评测仍在后台运行，请稍后刷新查看'
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : '评测失败'
  } finally {
    running.value = false
  }
}

async function openRun(id: string) {
  current.value = await api.getAskEvalRun(id)
}

onMounted(load)
</script>

<template>
  <div class="eval-page">
    <header>
      <div>
        <h1>标准问句回归</h1>
        <p>用已发布指标的标准问法检查认证查询是否仍能命中对应口径。</p>
      </div>
      <div class="eval-actions">
        <button type="button" @click="router.push('/ask')">返回问数</button>
        <button type="button" class="primary" :disabled="running" @click="run">{{ running ? '正在评测…' : '开始评测' }}</button>
      </div>
    </header>
    <p v-if="error" class="eval-error">{{ error }}</p>
    <p v-if="loading">正在加载评测集…</p>
    <section v-else class="eval-grid">
      <article>
        <h2>回归问句 {{ cases.length }}</h2>
        <table>
          <thead><tr><th>问句</th><th>期望指标</th></tr></thead>
          <tbody>
            <tr v-for="item in cases" :key="item.id">
              <td>{{ item.question }}</td>
              <td>{{ item.expectMetricId }}</td>
            </tr>
          </tbody>
        </table>
      </article>
      <article>
        <h2>最近评测</h2>
        <p v-if="current">通过 {{ current.passed }} / {{ current.total }}</p>
        <div class="eval-runs">
          <button v-for="item in runs" :key="item.id" type="button" @click="openRun(item.id)">
            {{ item.passed }}/{{ item.total }} · {{ item.startedAt }}
          </button>
        </div>
        <table v-if="current?.cases?.length">
          <thead><tr><th>问句</th><th>结果</th><th>说明</th></tr></thead>
          <tbody>
            <tr v-for="item in current.cases" :key="item.id">
              <td>{{ item.question }}</td>
              <td>{{ item.passed ? '通过' : '未通过' }}</td>
              <td>{{ item.reason || item.metricId || '—' }}</td>
            </tr>
          </tbody>
        </table>
      </article>
    </section>
  </div>
</template>

<style scoped>
.eval-page { height:100%; overflow:auto; padding:20px 24px; background:var(--color-background); }
header { display:flex; justify-content:space-between; gap:16px; align-items:flex-start; }
h1 { margin:0; font-size:22px; }
p { margin:6px 0 0; color:var(--color-muted-foreground); }
.eval-actions { display:flex; gap:8px; }
button { height:32px; padding:0 12px; border:1px solid var(--color-border); border-radius:8px; background:#fff; cursor:pointer; }
button.primary { background:var(--color-primary); color:#fff; border-color:var(--color-primary); }
.eval-error { color:#b42318; }
.eval-grid { display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-top:16px; }
article { background:#fff; border:1px solid var(--color-border); border-radius:12px; padding:16px; min-width:0; }
h2 { margin:0 0 12px; font-size:16px; }
table { width:100%; border-collapse:collapse; font-size:12px; }
th, td { padding:7px 8px; border-bottom:1px solid var(--color-border); text-align:left; vertical-align:top; }
.eval-runs { display:flex; flex-wrap:wrap; gap:8px; margin:8px 0 12px; }
@media (max-width: 980px) { .eval-grid { grid-template-columns:1fr; } }
</style>
