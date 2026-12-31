<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { NButton } from 'naive-ui'
import { api } from '../api'
import PageSpin from '../components/PageSpin.vue'
import type { Datasource } from '../types'

function emptyForm() {
  return { id: 0, name: '', jdbcUrl: '', username: 'root', password: '', driverClass: 'com.mysql.cj.jdbc.Driver' }
}

const sources = ref<Datasource[]>([])
const form = ref(emptyForm())
const loading = ref(false)
const error = ref('')
const notice = ref('')
const tables = ref<string[]>([])
const tableColumns = ref<string[]>([])
const selectedTable = ref('')

function showError(err: unknown, fallback: string) {
  error.value = err instanceof Error ? err.message : fallback
  notice.value = ''
}

function clearBrowse() {
  tables.value = []
  tableColumns.value = []
  selectedTable.value = ''
}

function resetSource() {
  form.value = emptyForm()
  clearBrowse()
  error.value = ''
  notice.value = ''
}

function editSource(source: Datasource) {
  form.value = { ...source, password: '' }
  clearBrowse()
  error.value = ''
  notice.value = ''
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    sources.value = await api.listDatasources()
    if (form.value.id && !sources.value.some((source) => source.id === form.value.id)) resetSource()
  } catch (err) {
    showError(err, '加载数据源失败')
  } finally {
    loading.value = false
  }
}

async function save() {
  const name = form.value.name.trim()
  const jdbcUrl = form.value.jdbcUrl.trim()
  if (!name) {
    showError(new Error('请填写数据源名称'), '请填写数据源名称')
    return
  }
  if (!jdbcUrl) {
    showError(new Error('请填写 JDBC 地址'), '请填写 JDBC 地址')
    return
  }
  error.value = ''
  notice.value = ''
  const payload: Record<string, string> = {
    name,
    jdbcUrl,
    username: form.value.username,
    driverClass: form.value.driverClass,
  }
  if (!form.value.id || form.value.password) payload.password = form.value.password
  try {
    const saved = form.value.id
      ? await api.updateDatasource(form.value.id, payload)
      : await api.createDatasource({ ...payload, password: form.value.password })
    await load()
    if (saved) editSource(saved)
    notice.value = '数据源已保存'
  } catch (err) {
    showError(err, '保存数据源失败')
  }
}

async function testSource(sourceId?: number) {
  error.value = ''
  notice.value = ''
  try {
    if (sourceId) await api.testDatasource(sourceId)
    else {
      await api.testDraft({
        jdbcUrl: form.value.jdbcUrl,
        username: form.value.username,
        password: form.value.password,
        driverClass: form.value.driverClass,
      })
    }
    notice.value = '连接成功'
  } catch (err) {
    showError(err, '连接失败')
  }
}

async function showTables() {
  if (!form.value.id) {
    showError(new Error('请先保存数据源，再读取表清单'), '请先保存数据源')
    return
  }
  error.value = ''
  notice.value = ''
  try {
    tables.value = await api.listTables(form.value.id)
    tableColumns.value = []
    selectedTable.value = ''
    notice.value = `读取到 ${tables.value.length} 张表`
  } catch (err) {
    showError(err, '读取表清单失败')
  }
}

async function showTableColumns(table: string) {
  if (!form.value.id) return
  error.value = ''
  notice.value = ''
  try {
    selectedTable.value = table
    tableColumns.value = await api.listColumns(form.value.id, table)
    notice.value = `${table} 有 ${tableColumns.value.length} 个字段`
  } catch (err) {
    showError(err, '读取字段失败')
  }
}

async function removeSource(source: Datasource) {
  if (!window.confirm(`删除数据源“${source.name}”？`)) return
  error.value = ''
  notice.value = ''
  const removingCurrent = form.value.id === source.id
  try {
    await api.deleteDatasource(source.id)
    if (removingCurrent) resetSource()
    await load()
    if (removingCurrent && sources.value[0]) editSource(sources.value[0])
    notice.value = '数据源已删除'
  } catch (err) {
    showError(err, '删除数据源失败')
  }
}

onMounted(async () => {
  await load()
  if (sources.value[0] && !form.value.id) editSource(sources.value[0])
})
</script>

<template>
  <PageSpin :show="loading" fill content-class="page">
    <Teleport defer to="#workspace-actions">
      <span class="spacer"></span>
      <n-button @click="load">刷新</n-button>
      <n-button type="primary" @click="resetSource">新建数据源</n-button>
    </Teleport>
    <p v-if="error" class="banner">{{ error }}</p>
    <p v-else-if="notice" class="banner ok">{{ notice }}</p>
    <div class="source-page list-wrap">
      <div class="list-head">
        <div>
          <h1>数据源</h1>
          <p class="muted">管理报表数据集使用的数据库连接，支持连接测试、表结构和字段查看。</p>
        </div>
        <span class="kind-tag">共 {{ sources.length }} 个数据源</span>
      </div>
      <div class="source-layout">
        <aside class="panel source-list">
          <div class="section-heading">
            <div>
              <h2>连接列表</h2>
              <p class="muted">选择数据源查看或编辑配置。</p>
            </div>
          </div>
          <div v-if="sources.length" class="card-list">
            <div
              v-for="source in sources"
              :key="source.id"
              class="card source-card"
              :class="{ selected: source.id === form.id }"
            >
              <button type="button" class="source-pick" @click="editSource(source)">
                <span class="source-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><path d="M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Zm0 0v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" /></svg>
                </span>
                <span class="source-info">
                  <b>{{ source.name }}</b>
                  <small :title="`${source.username} · ${source.jdbcUrl}`">{{ source.username }} · {{ source.jdbcUrl }}</small>
                </span>
              </button>
              <span class="source-actions">
                <button type="button" @click.stop="testSource(source.id)">测试</button>
                <button type="button" class="danger" @click.stop="removeSource(source)">删除</button>
              </span>
            </div>
          </div>
          <p v-else class="empty-state">暂无数据源，点击右上角“新建数据源”开始配置。</p>
        </aside>
        <form class="panel source-form" @submit.prevent="save">
          <div class="section-heading">
            <div>
              <h2>{{ form.id ? '编辑数据源' : '新建数据源' }}</h2>
              <p class="muted">{{ form.id ? `正在编辑数据源 #${form.id}` : '填写数据库连接信息后保存。' }}</p>
            </div>
            <span v-if="form.id" class="kind-tag">已保存</span>
          </div>
          <div class="field-grid">
            <label>名称<input v-model="form.name" placeholder="例如：华为云" /></label>
            <label>用户名<input v-model="form.username" /></label>
            <label class="span-2">JDBC 地址<input v-model="form.jdbcUrl" placeholder="jdbc:postgresql://127.0.0.1:5432/themetis_app" /></label>
            <label>密码<input v-model="form.password" type="password" placeholder="留空则保持原密码" /></label>
            <label>驱动<input v-model="form.driverClass" /></label>
          </div>
          <div class="inline form-actions">
            <button class="primary">保存</button>
            <button type="button" @click="testSource(form.id || undefined)">测试连接</button>
            <button type="button" @click="showTables">表清单</button>
            <button type="button" @click="resetSource">新建</button>
          </div>
          <div v-if="tables.length" class="source-results">
            <div class="result-heading">
              <h3>表清单</h3>
              <span class="muted">{{ tables.length }} 张表，点击表名查看字段</span>
            </div>
            <div class="table-chips">
              <button
                v-for="table in tables"
                :key="table"
                type="button"
                class="table-chip"
                :class="{ active: selectedTable === table }"
                @click="showTableColumns(table)"
              >
                {{ table }}
              </button>
            </div>
          </div>
          <div v-if="selectedTable" class="source-results">
            <div class="result-heading">
              <h3>{{ selectedTable }}</h3>
              <span class="muted">{{ tableColumns.length }} 个字段</span>
            </div>
            <div class="column-chips">
              <span v-for="column in tableColumns" :key="column" class="column-chip">{{ column }}</span>
            </div>
          </div>
        </form>
      </div>
    </div>
  </PageSpin>
</template>

<style scoped>
.source-page { gap: 16px; }
.source-layout {
  display: grid;
  grid-template-columns: minmax(280px, 0.78fr) minmax(0, 1.6fr);
  gap: 16px;
  align-items: start;
}
.panel.source-list,
.panel.source-form { padding: 18px; }
.source-list { display: flex; flex-direction: column; }
.source-list .card-list { margin-top: 0; }
.section-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}
.section-heading h2 { margin: 0; font-size: 15px; font-weight: 650; color: var(--color-heading); }
.section-heading p { margin: 4px 0 0; }
.source-card { display: flex; align-items: center; gap: 10px; min-width: 0; padding: 11px 12px; }
.source-pick {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: inherit;
  text-align: left;
}
.source-pick:hover { background: transparent; }
.source-pick:focus-visible { outline: 2px solid var(--color-ring); outline-offset: 3px; }
.source-icon {
  width: 34px;
  height: 34px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 9px;
  color: var(--color-primary);
  background: #eef3ff;
}
.source-icon svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.source-info { flex: 1; min-width: 0; }
.source-info b, .source-info small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.source-info small { margin-top: 3px; color: var(--color-muted-foreground); font-size: 11px; }
.source-actions { display: flex; gap: 5px; flex: none; }
.source-actions button { min-height: 26px; padding: 2px 8px; font-size: 12px; }
.empty-state {
  margin: 8px 0;
  padding: 24px 12px;
  text-align: center;
  color: var(--color-muted-foreground);
  border: 1px dashed var(--color-border-strong);
  border-radius: 10px;
}
.source-form .field-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 16px; }
.source-form .field-grid .span-2 { grid-column: 1 / -1; }
.source-form > .form-actions { margin-top: 16px; }
.source-results { margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--color-border); display: flex; flex-direction: column; gap: 10px; }
.result-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.result-heading h3 { margin: 0; font-size: 13px; font-weight: 650; color: var(--color-heading); }
.table-chips, .column-chips { display: flex; flex-wrap: wrap; gap: 7px; }
.table-chip { min-height: 28px; padding: 3px 10px; border-radius: 999px; border-color: var(--color-border); background: #f7f9fc; font-size: 12px; }
.table-chip:hover, .table-chip.active { border-color: var(--color-primary); background: #eef4ff; color: var(--color-primary); }
.column-chip { display: inline-flex; align-items: center; padding: 4px 9px; border-radius: 6px; background: #f3f5f9; color: #4a586b; font-family: var(--font-mono); font-size: 12px; }
@media (max-width: 1024px) {
  .source-layout { grid-template-columns: 1fr; }
}
@media (max-width: 620px) {
  .source-form .field-grid { grid-template-columns: 1fr; }
  .source-form .field-grid .span-2 { grid-column: auto; }
  .source-card { align-items: flex-start; flex-wrap: wrap; }
  .source-actions { width: 100%; justify-content: flex-end; }
}
</style>
