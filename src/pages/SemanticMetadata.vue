<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { NButton, NInput, NSelect } from 'naive-ui'
import { useRouter } from 'vue-router'
import { api } from '../api'
import PageSpin from '../components/PageSpin.vue'
import type {
  Datasource,
  SchemaCatalog,
  SchemaTableDetail,
  SchemaTableSummary,
  SemanticBlockedTable,
  SemanticCheck,
  SemanticMetadataDoc,
} from '../types'

const router = useRouter()
const loading = ref(false)
const listing = ref(false)
const detailing = ref(false)
const saving = ref(false)
const error = ref('')
const version = ref('')
const dirty = ref(false)
const checks = ref<SemanticCheck[]>([])
const draft = ref<SemanticMetadataDoc>(emptyDoc())
const piiText = ref('')
const sensitiveText = ref<Record<string, string>>({})
const datasources = ref<Datasource[]>([])
const datasourceId = ref(2)
const catalog = ref<SchemaCatalog | null>(null)
const schema = ref('')
const keyword = ref('')
const tables = ref<SchemaTableSummary[]>([])
const selected = ref('')
const detail = ref<SchemaTableDetail | null>(null)
const showGovernance = ref(false)
const showBlocked = ref(false)
const checked = ref<string[]>([])

const datasourceOptions = computed(() =>
  datasources.value.map(item => ({ label: `${item.name} (#${item.id})`, value: item.id })),
)
const schemaOptions = computed(() =>
  (catalog.value?.schemas || []).map(item => ({
    label: `${item.name} · ${item.tableCount} 张表`,
    value: item.name,
  })),
)
const blockedCount = computed(() =>
  tables.value.filter(item => isBlocked(item.name)).length,
)
const filteredTables = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  return tables.value.filter(item => {
    const blocked = isBlocked(item.name)
    if (showBlocked.value ? !blocked : blocked) return false
    if (!q) return true
    return item.name.toLowerCase().includes(q) || (item.comment || '').toLowerCase().includes(q)
  })
})
const checkedSet = computed(() => new Set(checked.value))
const allVisibleChecked = computed(() =>
  filteredTables.value.length > 0 && filteredTables.value.every(item => checkedSet.value.has(item.name)),
)

function emptyDoc(): SemanticMetadataDoc {
  return {
    defaultTenant: '100008',
    defaultDatasourceId: 2,
    defaultDateRange: { start: '', end: '' },
    piiColumns: [],
    tables: [],
    blockedTables: [],
  }
}

function fill(next: SemanticMetadataDoc) {
  draft.value = {
    defaultTenant: next.defaultTenant || '100008',
    defaultDatasourceId: Number(next.defaultDatasourceId || 2),
    defaultDateRange: {
      start: next.defaultDateRange?.start || '',
      end: next.defaultDateRange?.end || '',
    },
    piiColumns: next.piiColumns || [],
    tables: (next.tables || []).map(item => ({
      schema: item.schema || '',
      name: item.name || '',
      tenantColumn: item.tenantColumn || 'tenant_id',
      periodColumn: item.periodColumn || '',
      snapshotColumn: item.snapshotColumn || '',
      periodKind: item.periodKind || '',
      sensitiveColumns: item.sensitiveColumns || [],
    })),
    blockedTables: (next.blockedTables || []).map(item => ({
      datasourceId: item.datasourceId,
      schema: item.schema || '',
      name: item.name || '',
    })),
  }
  piiText.value = draft.value.piiColumns.join('，')
  const texts: Record<string, string> = {}
  draft.value.tables.forEach(table => {
    texts[`${table.schema}.${table.name}`] = (table.sensitiveColumns || []).join('，')
  })
  sensitiveText.value = texts
}

function payload(): SemanticMetadataDoc {
  return {
    ...draft.value,
    defaultDatasourceId: Number(draft.value.defaultDatasourceId),
    piiColumns: piiText.value.split(/[,，\n]/).map(item => item.trim()).filter(Boolean),
    tables: draft.value.tables.map(table => ({
      ...table,
      sensitiveColumns: (sensitiveText.value[`${table.schema}.${table.name}`] || '')
        .split(/[,，\n]/).map(item => item.trim()).filter(Boolean),
    })),
    blockedTables: draft.value.blockedTables,
  }
}

function isBlocked(name: string) {
  return draft.value.blockedTables.some(item =>
    item.schema === schema.value
    && item.name === name
    && (!item.datasourceId || item.datasourceId === datasourceId.value),
  )
}

function preferredSchema(next: SchemaCatalog) {
  const names = next.schemas.map(item => item.name)
  if (names.includes('themetis_data')) return 'themetis_data'
  return names[0] || ''
}

function preferredTable(rows: SchemaTableSummary[]) {
  const visible = rows.filter(item => !isBlocked(item.name))
  return visible.find(item => item.name === 'mrp_business_jit_ok_rate')?.name
    || visible.find(item => item.comment)?.name
    || visible[0]?.name
    || ''
}

async function loadGovernance() {
  const state = await api.getSemanticMetadata()
  version.value = state.publishedVersion || ''
  dirty.value = state.dirty
  fill(state.draft)
  datasourceId.value = Number(state.published.defaultDatasourceId || state.draft.defaultDatasourceId || 2)
}

async function loadCatalog() {
  catalog.value = await api.getSchemaCatalog(datasourceId.value)
  const names = catalog.value.schemas.map(item => item.name)
  if (!names.includes(schema.value)) {
    schema.value = preferredSchema(catalog.value)
  }
}

async function loadTables() {
  if (!schema.value) {
    tables.value = []
    selected.value = ''
    detail.value = null
    checked.value = []
    return
  }
  listing.value = true
  try {
    const result = await api.getSchemaTables(datasourceId.value, schema.value)
    tables.value = result.tables || []
    checked.value = checked.value.filter(name => tables.value.some(item => item.name === name))
    const visible = tables.value.filter(item => showBlocked.value ? isBlocked(item.name) : !isBlocked(item.name))
    if (!visible.some(item => item.name === selected.value)) {
      selected.value = showBlocked.value ? (visible[0]?.name || '') : preferredTable(tables.value)
    }
  } finally {
    listing.value = false
  }
}

async function loadDetail() {
  if (!schema.value || !selected.value) {
    detail.value = null
    return
  }
  detailing.value = true
  try {
    detail.value = await api.getSchemaTable(datasourceId.value, schema.value, selected.value)
  } finally {
    detailing.value = false
  }
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    datasources.value = await api.listDatasources()
    await loadGovernance()
    if (!datasources.value.some(item => item.id === datasourceId.value) && datasources.value[0]) {
      datasourceId.value = datasources.value[0].id
    }
    await loadCatalog()
    await loadTables()
    await loadDetail()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '加载失败'
  } finally {
    loading.value = false
  }
}

async function changeDatasource(value: number) {
  datasourceId.value = value
  schema.value = ''
  selected.value = ''
  checked.value = []
  error.value = ''
  try {
    await loadCatalog()
    await loadTables()
    await loadDetail()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '读取 schema 失败'
  }
}

async function changeSchema(value: string) {
  schema.value = value
  selected.value = ''
  checked.value = []
  error.value = ''
  try {
    await loadTables()
    await loadDetail()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '读取表清单失败'
  }
}

async function selectTable(name: string) {
  selected.value = name
  error.value = ''
  try {
    await loadDetail()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '读取表结构失败'
  }
}

function toggleChecked(name: string, event: Event) {
  const on = (event.target as HTMLInputElement).checked
  if (on) {
    if (!checked.value.includes(name)) checked.value = [...checked.value, name]
  } else {
    checked.value = checked.value.filter(item => item !== name)
  }
}

function toggleAllVisible(event: Event) {
  const on = (event.target as HTMLInputElement).checked
  const names = filteredTables.value.map(item => item.name)
  if (on) {
    checked.value = Array.from(new Set([...checked.value, ...names]))
  } else {
    const hide = new Set(names)
    checked.value = checked.value.filter(name => !hide.has(name))
  }
}

async function persistBlocked(next: SemanticBlockedTable[]) {
  saving.value = true
  error.value = ''
  try {
    draft.value.blockedTables = next
    const state = await api.saveSemanticMetadata(payload())
    dirty.value = state.dirty
    fill(state.draft)
    checked.value = []
    await loadTables()
    await loadDetail()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '保存屏蔽清单失败'
  } finally {
    saving.value = false
  }
}

async function blockSelected() {
  if (!checked.value.length) {
    error.value = '请先在左侧列表勾选要屏蔽的表。'
    return
  }
  const next = [...draft.value.blockedTables]
  checked.value.forEach(name => {
    const exists = next.some(item =>
      item.schema === schema.value
      && item.name === name
      && (!item.datasourceId || item.datasourceId === datasourceId.value),
    )
    if (!exists) {
      next.push({ datasourceId: datasourceId.value, schema: schema.value, name })
    }
  })
  await persistBlocked(next)
}

async function unblockSelected() {
  if (!checked.value.length) {
    error.value = '请先勾选要取消屏蔽的表。'
    return
  }
  const remove = new Set(checked.value)
  const next = draft.value.blockedTables.filter(item =>
    !(item.schema === schema.value
      && remove.has(item.name)
      && (!item.datasourceId || item.datasourceId === datasourceId.value)),
  )
  await persistBlocked(next)
}

async function toggleBlockedView() {
  showBlocked.value = !showBlocked.value
  checked.value = []
  selected.value = ''
  await loadTables()
  await loadDetail()
}

async function save() {
  saving.value = true
  error.value = ''
  try {
    const state = await api.saveSemanticMetadata(payload())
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
    const result = await api.validateSemanticMetadata()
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
    const result = await api.publishSemanticMetadata()
    await loadGovernance()
    checks.value = [{ name: 'publish', ok: true, message: `已发布为 ${result.version}` }]
  } catch (err) {
    error.value = err instanceof Error ? err.message : '发布失败'
  }
}

function addTable() {
  draft.value.tables.push({
    schema: schema.value || 'themetis_data',
    name: '',
    tenantColumn: 'tenant_id',
    periodColumn: '',
    snapshotColumn: '',
    periodKind: '',
    sensitiveColumns: [],
  })
}

function typeText(value: string) {
  return ({
    TABLE: '表',
    VIEW: '视图',
    'MATERIALIZED VIEW': '物化视图',
    'PARTITIONED TABLE': '分区表',
  } as Record<string, string>)[value] || value
}

watch(selected, () => {
  const row = document.querySelector('.table-list .row.active')
  row?.scrollIntoView({ block: 'nearest' })
})

onMounted(() => {
  void load()
})
</script>

<template>
  <PageSpin :show="loading" class="semantic-metadata page">
    <Teleport defer to="#workspace-actions">
      <n-button quaternary @click="router.push('/semantic/metrics')">返回指标列表</n-button>
      <n-button @click="load">刷新结构</n-button>
      <n-button type="primary" @click="publish">发布元数据</n-button>
    </Teleport>
    <p v-if="error" class="banner">{{ error }}</p>
    <div class="list-head">
      <h1>元数据</h1>
      <p class="muted">
        读取数据源中的 schema、物理表结构、字段含义注释、约束、索引和关联关系。
        临时表和废弃表可在左侧批量勾选后屏蔽。当前发布版 {{ version || '—' }}{{ dirty ? ' · 有未发布修改' : '' }}
      </p>
    </div>

    <section class="toolbar">
      <n-select :value="datasourceId" :options="datasourceOptions" style="width: 240px" @update:value="changeDatasource" />
      <n-select :value="schema" :options="schemaOptions" style="width: 280px" @update:value="changeSchema" />
      <n-input v-model:value="keyword" placeholder="搜索表名或表注释" style="width: 260px" />
      <span class="muted">
        {{ catalog?.datasourceName || '—' }} · {{ catalog?.dialect || '—' }} ·
        {{ filteredTables.length }} 张表 · 已屏蔽 {{ blockedCount }}
      </span>
    </section>

    <div class="browser">
      <aside class="table-list panel">
        <div class="list-tools">
          <label class="check-all">
            <input type="checkbox" :checked="allVisibleChecked" :disabled="!filteredTables.length" @change="toggleAllVisible" />
            全选
          </label>
          <div class="list-actions">
            <n-button v-if="!showBlocked" size="small" :disabled="!checked.length" :loading="saving" @click="blockSelected">屏蔽</n-button>
            <n-button v-else size="small" :disabled="!checked.length" :loading="saving" @click="unblockSelected">取消屏蔽</n-button>
            <n-button size="small" @click="toggleBlockedView">
              {{ showBlocked ? '返回可用表' : '查看已屏蔽' }}
            </n-button>
          </div>
        </div>
        <p v-if="listing" class="muted pad">正在读取表清单…</p>
        <p v-else-if="!filteredTables.length" class="muted pad">
          {{ showBlocked ? '当前没有已屏蔽的表。' : '这个 schema 下没有匹配的表。' }}
        </p>
        <div
          v-for="item in filteredTables"
          :key="item.name"
          class="row"
          :class="{ active: item.name === selected, blocked: isBlocked(item.name) }"
        >
          <input
            type="checkbox"
            :checked="checkedSet.has(item.name)"
            @click.stop
            @change="toggleChecked(item.name, $event)"
          />
          <button type="button" @click="selectTable(item.name)">
            <strong>{{ item.name }}</strong>
            <span>{{ item.comment || typeText(item.type) }}</span>
          </button>
        </div>
      </aside>

      <section class="detail panel">
        <p v-if="detailing" class="muted">正在读取表结构…</p>
        <template v-else-if="detail">
          <header class="detail-head">
            <div>
              <h2>{{ detail.schema }}.{{ detail.name }}</h2>
              <p class="muted">{{ typeText(detail.type) }}{{ detail.comment ? ` · ${detail.comment}` : '' }}</p>
            </div>
            <span class="muted">约 {{ detail.estimatedRows ?? '—' }} 行</span>
          </header>

          <h3>字段</h3>
          <div class="grid-wrap">
          <table class="grid">
            <thead>
              <tr>
                <th>#</th>
                <th>字段</th>
                <th>类型</th>
                <th>可空</th>
                <th>默认值</th>
                <th>含义注释</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="column in detail.columns" :key="column.name">
                <td>{{ column.ordinal }}</td>
                <td>
                  <code>{{ column.name }}</code>
                  <em v-if="column.primaryKey">主键</em>
                </td>
                <td>{{ column.type }}</td>
                <td>{{ column.nullable ? '是' : '否' }}</td>
                <td>{{ column.defaultValue || '—' }}</td>
                <td>{{ column.comment || '—' }}</td>
              </tr>
            </tbody>
          </table>
          </div>

          <h3>约束</h3>
          <p v-if="!detail.constraints.length" class="muted">这张表没有登记约束。</p>
          <ul v-else class="plain">
            <li v-for="item in detail.constraints" :key="item.name">
              <b>{{ item.type }}</b> {{ item.name }}
              <span>{{ item.definition }}</span>
            </li>
          </ul>

          <h3>索引</h3>
          <p v-if="!detail.indexes.length" class="muted">这张表没有索引。</p>
          <ul v-else class="plain">
            <li v-for="item in detail.indexes" :key="item.name">
              <b>{{ item.primary ? '主键索引' : item.unique ? '唯一索引' : '索引' }}</b> {{ item.name }}
              <span>{{ item.definition }}</span>
            </li>
          </ul>

          <h3>关联关系</h3>
          <p v-if="!detail.relations.length && !detail.commentRelations.length" class="muted">这张表没有物理外键，字段注释里也没有写明关联。</p>
          <ul v-if="detail.relations.length" class="plain">
            <li v-for="item in detail.relations" :key="`${item.direction}-${item.name}`">
              <b>{{ item.direction === 'incoming' ? '被引用' : '引用' }}</b>
              {{ item.fromSchema }}.{{ item.fromTable }} ({{ item.fromColumns.join(', ') }})
              → {{ item.toSchema }}.{{ item.toTable }} ({{ item.toColumns.join(', ') }})
              <span>{{ item.definition }}</span>
            </li>
          </ul>
          <ul v-if="detail.commentRelations.length" class="plain">
            <li v-for="item in detail.commentRelations" :key="`${item.column}-${item.target}`">
              <b>注释关联</b> {{ item.column }} → {{ item.target }}
              <span>{{ item.comment }}</span>
            </li>
          </ul>
        </template>
        <p v-else class="muted">请选择左侧的表。</p>
      </section>
    </div>

    <section class="panel governance">
      <button type="button" class="toggle" @click="showGovernance = !showGovernance">
        {{ showGovernance ? '收起问数默认口径' : '展开问数默认口径' }}
      </button>
      <p class="muted">默认租户、期次列和敏感字段仍按发布版本维护。草稿不会进入问数。{{ dirty ? ' 有未发布修改' : '' }}</p>
      <template v-if="showGovernance">
        <div class="form">
          <label>默认租户 <n-input v-model:value="draft.defaultTenant" /></label>
          <label>默认数据源 <n-input :value="String(draft.defaultDatasourceId)" @update:value="draft.defaultDatasourceId = Number($event || 0)" /></label>
          <label>默认开始日期 <n-input v-model:value="draft.defaultDateRange.start" /></label>
          <label>默认结束日期 <n-input v-model:value="draft.defaultDateRange.end" /></label>
          <label>敏感字段 <n-input v-model:value="piiText" type="textarea" :rows="2" /></label>
        </div>
        <article v-for="table in draft.tables" :key="`${table.schema}.${table.name}`" class="card">
          <label>Schema <n-input v-model:value="table.schema" /></label>
          <label>表名 <n-input v-model:value="table.name" /></label>
          <label>租户列 <n-input v-model:value="table.tenantColumn" /></label>
          <label>期次列 <n-input v-model:value="table.periodColumn" /></label>
          <label>快照列 <n-input v-model:value="table.snapshotColumn" /></label>
          <label>时间类型 <n-input v-model:value="table.periodKind" /></label>
          <label>表内敏感字段 <n-input v-model:value="sensitiveText[`${table.schema}.${table.name}`]" /></label>
        </article>
        <div class="gov-actions">
          <n-button @click="addTable">新增来源表</n-button>
          <n-button :loading="saving" @click="save">保存草稿</n-button>
          <n-button @click="validate">提交校验</n-button>
          <n-button type="primary" @click="publish">发布元数据</n-button>
        </div>
        <ul v-if="checks.length" class="checks">
          <li v-for="item in checks" :key="item.name" :class="{ bad: !item.ok }">
            {{ item.name }} · {{ item.ok ? (item.message || '通过') : (item.message || '未通过') }}
          </li>
        </ul>
      </template>
    </section>
  </PageSpin>
</template>

<style scoped>
.semantic-metadata.page { padding: 20px 24px 32px; overflow: auto; height: 100%; }
.list-head h1 { margin: 0 0 4px; font-size: 22px; }
.muted { color: #8491a5; font-size: 13px; }
.banner { color: #c2410c; margin: 0 0 12px; }
.toolbar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-bottom: 12px; }
.browser { display: grid; grid-template-columns: 320px minmax(0, 1fr); gap: 12px; min-height: 560px; }
.panel { background: #fff; border: 1px solid #e8edf5; border-radius: 12px; }
.table-list { overflow: auto; max-height: 72vh; padding: 8px; }
.list-tools { display: flex; align-items: center; gap: 8px; flex-wrap: nowrap; padding: 4px 6px 10px; border-bottom: 1px solid #eef2f8; margin-bottom: 6px; }
.check-all { flex: 1; min-width: 0; display: flex; flex-direction: row; align-items: center; gap: 6px; font-size: 13px; color: #5c6b82; white-space: nowrap; }
.check-all input { width: auto; margin: 0; flex: none; }
.list-actions { display: flex; align-items: center; gap: 6px; margin-left: auto; flex: none; }
.list-actions :deep(.n-button) { flex: none; }
.table-list .row { display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 6px; align-items: start; border-radius: 8px; padding: 4px 6px; }
.table-list .row.active, .table-list .row:hover { background: #f2f6ff; }
.table-list .row.blocked strong { color: #8491a5; }
.table-list .row > button { width: 100%; text-align: left; border: 0; background: transparent; border-radius: 8px; padding: 4px 0; cursor: pointer; display: block; }
.table-list .row > button strong { display: block; font-size: 13px; color: #1f2a3d; overflow-wrap: anywhere; }
.table-list .row > button span { display: block; color: #8491a5; font-size: 12px; margin-top: 2px; overflow-wrap: anywhere; }
.detail { padding: 16px; overflow: auto; max-height: 72vh; }
.detail-head { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.detail h2 { margin: 0 0 4px; font-size: 18px; }
.detail h3 { margin: 18px 0 8px; font-size: 15px; }
.grid-wrap { overflow-x: auto; }
.grid { width: 100%; min-width: 640px; border-collapse: collapse; font-size: 13px; }
.grid th, .grid td { padding: 8px 10px; text-align: left; border-bottom: 1px solid #eef2f8; vertical-align: top; }
.grid th { color: #5c6b82; background: #f8fafc; }
.grid em { margin-left: 6px; font-style: normal; color: #3167f6; font-size: 12px; }
.plain { padding-left: 18px; margin: 0; }
.plain li { margin-bottom: 8px; }
.plain span { display: block; color: #5c6b82; font-size: 12px; overflow-wrap: anywhere; }
.governance { margin-top: 16px; padding: 16px; }
.toggle { border: 0; background: transparent; color: #3167f6; cursor: pointer; padding: 0; font-size: 14px; }
.form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 12px 0; }
.form label, .card label { display: block; font-size: 13px; color: #5c6b82; }
.form :deep(.n-input), .card :deep(.n-input) { margin-top: 6px; }
.card { border: 1px solid #eef2f8; border-radius: 10px; padding: 12px; margin-bottom: 12px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.gov-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.checks { padding-left: 18px; }
.checks .bad { color: #c2410c; }
.pad { padding: 8px; }
code { font-size: 13px; background: #f1f5f9; padding: 2px 6px; border-radius: 4px; }
@media (max-width: 980px) {
  .browser, .form, .card { grid-template-columns: 1fr; }
  .table-list, .detail { max-height: none; }
}
</style>
