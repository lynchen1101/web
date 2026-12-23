<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { NButton, NInput, NModal } from 'naive-ui'
import { useRouter } from 'vue-router'
import { api } from '../api'
import PageSpin from '../components/PageSpin.vue'
import type { ReportConfigParam } from '../types'

const router = useRouter()
const loading = ref(false)
const rows = ref<ReportConfigParam[]>([])
const error = ref('')
const showEditor = ref(false)
const editing = ref<ReportConfigParam | null>(null)
const form = ref({ paramCode: '', paramName: '', paramValue: '' })
const saving = ref(false)

async function load() {
  loading.value = true
  error.value = ''
  try {
    rows.value = await api.listReportParams()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '加载失败'
  } finally {
    loading.value = false
  }
}

function openCreate() {
  editing.value = null
  form.value = { paramCode: '', paramName: '', paramValue: '' }
  showEditor.value = true
}

function openEdit(row: ReportConfigParam) {
  editing.value = row
  form.value = {
    paramCode: row.paramCode,
    paramName: row.paramName,
    paramValue: row.paramValue ?? '',
  }
  showEditor.value = true
}

async function save() {
  const code = form.value.paramCode.trim()
  const name = form.value.paramName.trim()
  if (!code || !name) {
    error.value = '编码和名称不能为空'
    return
  }
  saving.value = true
  error.value = ''
  try {
    const payload = {
      paramCode: code,
      paramName: name,
      paramValue: form.value.paramValue.trim() || null,
    }
    if (editing.value) {
      await api.updateReportParam(editing.value.id, payload)
    } else {
      await api.createReportParam(payload)
    }
    showEditor.value = false
    await load()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '保存失败'
  } finally {
    saving.value = false
  }
}

async function remove(row: ReportConfigParam) {
  if (!window.confirm(`删除参数「${row.paramName}」？`)) return
  error.value = ''
  try {
    await api.deleteReportParam(row.id)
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
  <PageSpin :show="loading" class="report-params page">
    <Teleport defer to="#workspace-actions">
      <n-button quaternary @click="router.push('/reports')">返回报表列表</n-button>
      <n-button type="primary" :disabled="loading" @click="openCreate">新建参数</n-button>
    </Teleport>

    <p v-if="error" class="banner">{{ error }}</p>

    <div class="list-head">
      <div>
        <h1>参数配置</h1>
        <p class="muted">维护报表平台运行参数（表 rs_report_param）</p>
      </div>
    </div>

    <section class="panel">
      <table class="table">
        <thead>
          <tr>
            <th>编码</th>
            <th>名称</th>
            <th>值</th>
            <th class="col-time">更新</th>
            <th class="col-actor">更新人</th>
            <th class="col-more"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="!rows.length">
            <td colspan="6" class="muted">暂无参数，点击「新建参数」添加。</td>
          </tr>
          <tr v-for="row in rows" :key="row.id">
            <td><code>{{ row.paramCode }}</code></td>
            <td>{{ row.paramName }}</td>
            <td class="value-cell">{{ row.paramValue || '—' }}</td>
            <td class="muted col-time">{{ row.updatedAt?.slice(0, 16).replace('T', ' ') }}</td>
            <td class="muted col-actor">{{ row.updatedBy || '—' }}</td>
            <td class="actions">
              <button type="button" @click="openEdit(row)">编辑</button>
              <button type="button" class="danger" @click="remove(row)">删除</button>
            </td>
          </tr>
        </tbody>
      </table>
    </section>

    <n-modal v-model:show="showEditor" preset="card" :title="editing ? '编辑参数' : '新建参数'" style="max-width: 480px">
      <div class="form">
        <label>编码 <n-input v-model:value="form.paramCode" placeholder="如 mpo.default_period" /></label>
        <label>名称 <n-input v-model:value="form.paramName" placeholder="显示名称" /></label>
        <label>值 <n-input v-model:value="form.paramValue" type="textarea" :rows="3" placeholder="参数值" /></label>
      </div>
      <template #footer>
        <n-button @click="showEditor = false">取消</n-button>
        <n-button type="primary" :loading="saving" @click="save">保存</n-button>
      </template>
    </n-modal>
  </PageSpin>
</template>

<style scoped>
.report-params.page { padding: 20px 24px 32px; }
.list-head { margin-bottom: 16px; }
.list-head h1 { margin: 0 0 4px; font-size: 22px; }
.muted { color: #8491a5; font-size: 13px; }
.banner { color: #c2410c; margin: 0 0 12px; }
.panel { background: #fff; border-radius: 12px; border: 1px solid #e8edf5; overflow: auto; }
.table { width: 100%; border-collapse: collapse; font-size: 14px; }
.table th, .table td { padding: 12px 14px; text-align: left; border-bottom: 1px solid #eef2f8; }
.table th { font-weight: 600; color: #5c6b82; background: #f8fafc; }
.value-cell { max-width: 360px; word-break: break-all; }
.col-time { width: 130px; white-space: nowrap; }
.col-actor { width: 88px; }
.col-more { width: 120px; }
.actions { display: flex; gap: 8px; }
.actions button { border: 0; background: transparent; color: #3167f6; cursor: pointer; font-size: 13px; }
.actions button.danger { color: #d9363e; }
.form label { display: block; margin-bottom: 14px; font-size: 13px; color: #5c6b82; }
.form :deep(.n-input) { margin-top: 6px; }
code { font-size: 13px; background: #f1f5f9; padding: 2px 6px; border-radius: 4px; }
</style>