<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { NDropdown } from 'naive-ui'
import { useRoute, useRouter } from 'vue-router'
import ColumnCanvas from '../components/ColumnCanvas.vue'
import GridView from '../components/GridView.vue'
import { api } from '../api'
import { boardHref } from '../reportKind'
import type { Dataset, Datasource, QueryResult } from '../types'
import {
  cellKey,
  colName,
  clearContent,
  displayText,
  deleteCols,
  deleteRows,
  insertCol,
  insertRow,
  mergeSelection,
  normalizeLayout,
  normalizeRange,
  normalizeTemplate,
  patchStyle,
  setBinding,
  setCellFields,
  setColWidth,
  setRowHeights,
  setText,
  unmergeSelection,
  type Binding,
  type Cell,
  type CellRule,
  type CellStyle,
  type Merge,
  type Range,
  type ReportChart,
  type ReportLink,
  type ReportParam,
  type ReportPivot,
  type Template,
} from '../grid'

const route = useRoute()
const router = useRouter()
const id = computed(() => Number(route.params.id))
const lockedBoard = ref<string | null>(null)
const isBoardMode = ref(false)
const reportKind = ref<'sheet' | 'board'>('sheet')
const entryPath = ref('')
const name = ref('')
const description = ref('')
const template = ref<Template | null>(null)
const datasources = ref<Datasource[]>([])
const datasets = ref<Dataset[]>([])
const columns = ref<Record<string, string[]>>({})
const trial = ref<QueryResult | null>(null)
const extractedParams = ref<string[] | null>(null)
const tab = ref<'source' | 'dataset' | 'param' | 'chart'>('dataset')
const propTab = ref<'content' | 'look' | 'data'>('content')
const error = ref('')
const notice = ref('')
const anchor = ref({ r: 0, c: 0 })
const focusBand = ref<'column' | 'title' | 'cell'>('column')
const pageBlock = ref<'table' | 'chart' | 'filter'>('table')
const blockOver = ref<'table' | 'chart' | 'filter' | null>(null)
const selection = ref<Range>({ r1: 0, c1: 0, r2: 0, c2: 0 })
const editing = ref<{ r: number; c: number; text: string } | null>(null)
const sourceForm = ref({ id: 0, name: '', jdbcUrl: '', username: 'root', password: '', driverClass: 'com.mysql.cj.jdbc.Driver' })
const datasetForm = ref({ id: 0, name: '', datasourceId: 0, sql: '', kind: 'sql' })
const paramForm = ref<ReportParam>({ name: '', label: '', type: 'text', defaultValue: '', options: '' })
const editingParam = ref<string | null>(null)
const chartForm = ref<ReportChart>({ title: '', type: 'bar', dataset: '', categoryField: '', valueField: '' })
const editingChart = ref<number | null>(null)
const tables = ref<string[]>([])
const tableColumns = ref<string[]>([])
const formatClipboard = ref<CellStyle | null>(null)
const dictForm = ref({ name: '', lines: '' })
const ruleForm = ref<CellRule>({ op: 'gt', value: '', color: '#dc2626', background: '#fee2e2' })
const pivotForm = ref<ReportPivot>({ dataset: '', rowField: '', colField: '', valueField: '', row: 0, col: 0 })
const pivotChild = ref({ row: '', col: '' })
const linkForm = ref<ReportLink>({ masterDataset: '', masterField: '', detailDataset: '', detailField: '' })

function cellMeaningful(cell?: Cell) {
  return !!cell && (!!cell.binding || !!(cell.text || '').trim() || (!!cell.kind && cell.kind !== 'text'))
}

const bands = computed(() => {
  const current = template.value
  if (!current) return null
  let detail = -1
  for (let r = 0; r < current.rowCount && detail < 0; r++) {
    for (let c = 0; c < current.colCount; c++) {
      if (current.cells[cellKey(r, c)]?.binding) {
        detail = r
        break
      }
    }
  }
  if (detail < 0) detail = Math.min(2, current.rowCount - 1)
  const header = detail > 0 ? detail - 1 : 0
  const title = header > 0 ? 0 : -1
  const keep = new Set([header, detail])
  if (title >= 0) keep.add(title)
  let simple = true
  for (const [key, cell] of Object.entries(current.cells)) {
    if (!keep.has(Number(key.split(',')[0])) && cellMeaningful(cell)) simple = false
  }
  return { title, header, detail, simple }
})

const columnCanvas = computed(() => !!bands.value?.simple)

function dataPos() {
  const band = bands.value
  if (columnCanvas.value && band && focusBand.value === 'column') return { r: band.detail, c: anchor.value.c }
  return { r: anchor.value.r, c: anchor.value.c }
}

function headerPos() {
  const band = bands.value
  if (columnCanvas.value && band && focusBand.value === 'column') return { r: band.header, c: anchor.value.c }
  return { r: anchor.value.r, c: anchor.value.c }
}

const focusCell = computed(() => template.value?.cells[cellKey(anchor.value.r, anchor.value.c)])
const nameCell = computed(() => template.value?.cells[cellKey(headerPos().r, headerPos().c)])
const valueCell = computed(() => template.value?.cells[cellKey(dataPos().r, dataPos().c)])
const canvasLabel = computed(() => {
  if (columnCanvas.value && focusBand.value === 'title') return '标题'
  if (columnCanvas.value && focusBand.value === 'column') return nameCell.value?.text?.trim() || `列 ${anchor.value.c + 1}`
  return `${colName(anchor.value.c)}${anchor.value.r + 1}`
})
const inspectorCaption = computed(() => {
  if (columnCanvas.value && focusBand.value === 'title') return '标题'
  if (columnCanvas.value && focusBand.value === 'column') return `列 ${canvasLabel.value}`
  return `单元格 ${canvasLabel.value}`
})
const textLabel = computed(() => {
  if (columnCanvas.value && focusBand.value === 'title') return '标题'
  if (columnCanvas.value && focusBand.value === 'column') return '列名'
  return '文本'
})
const activeDataset = computed(() => datasets.value.find((item) => item.name === valueCell.value?.binding?.dataset))
const fieldOptions = computed(() => {
  const datasetName = valueCell.value?.binding?.dataset || datasetForm.value.name
  return columns.value[datasetName] ?? []
})

function selectColumn(column: number) {
  const band = bands.value
  if (!template.value || !band) return
  pageBlock.value = 'table'
  const c = Math.max(0, Math.min(column, template.value.colCount - 1))
  focusBand.value = 'column'
  anchor.value = { r: band.header, c }
  selection.value = { r1: band.header, c1: c, r2: band.header, c2: c }
}

function selectTitle() {
  const band = bands.value
  if (!template.value || !band || band.title < 0) return
  pageBlock.value = 'table'
  focusBand.value = 'title'
  anchor.value = { r: band.title, c: 0 }
  const merge = template.value.merges.find((item) => item.r === band.title && item.c === 0)
  selection.value = merge
    ? { r1: merge.r, c1: merge.c, r2: merge.r + merge.rowSpan - 1, c2: merge.c + merge.colSpan - 1 }
    : { r1: band.title, c1: 0, r2: band.title, c2: 0 }
}

function addColumn() {
  if (!template.value) return
  const before = template.value.colCount
  const titleRow = bands.value?.title ?? -1
  changeTemplate((current) => {
    const next = insertCol(current, current.colCount)
    if (titleRow < 0) return next
    return {
      ...next,
      merges: next.merges.map((merge) => (
        merge.r === titleRow && merge.c === 0 && merge.colSpan === before
          ? { ...merge, colSpan: before + 1 }
          : merge
      )),
    }
  })
  selectColumn(before)
}

function removeColumn() {
  if (!template.value || focusBand.value !== 'column' || template.value.colCount <= 1) return
  const column = anchor.value.c
  changeTemplate((current) => deleteCols(current, column, column))
  selectColumn(Math.min(column, (template.value?.colCount ?? 1) - 1))
}

function dropOnColumn(payload: { column: number; dataset: string; field: string }) {
  const band = bands.value
  if (!template.value || !band) return
  template.value = setBinding(template.value, band.detail, payload.column, {
    dataset: payload.dataset,
    field: payload.field,
    expand: 'down',
  })
  selectColumn(payload.column)
}

function showError(err: unknown, fallback: string) {
  error.value = err instanceof Error ? err.message : fallback
  notice.value = ''
}

function changeTemplate(mutator: (current: Template) => Template) {
  if (!template.value) return
  try {
    template.value = mutator(template.value)
    error.value = ''
  } catch (err) {
    showError(err, '操作失败')
  }
}

function clampSelection() {
  if (!template.value) return
  const box = normalizeRange(selection.value)
  const r1 = Math.min(box.r1, template.value.rowCount - 1)
  const c1 = Math.min(box.c1, template.value.colCount - 1)
  const r2 = Math.min(box.r2, template.value.rowCount - 1)
  const c2 = Math.min(box.c2, template.value.colCount - 1)
  selection.value = { r1, c1, r2, c2 }
  anchor.value = { r: r1, c: c1 }
}

function selectStart(payload: { r: number; c: number; shift: boolean; merge: Merge | null }) {
  commitEdit()
  pageBlock.value = 'table'
  focusBand.value = 'cell'
  if (payload.shift) {
    selection.value = normalizeRange({ r1: anchor.value.r, c1: anchor.value.c, r2: payload.r, c2: payload.c })
    return
  }
  if (payload.merge) {
    anchor.value = { r: payload.merge.r, c: payload.merge.c }
    selection.value = {
      r1: payload.merge.r,
      c1: payload.merge.c,
      r2: payload.merge.r + payload.merge.rowSpan - 1,
      c2: payload.merge.c + payload.merge.colSpan - 1,
    }
    return
  }
  anchor.value = { r: payload.r, c: payload.c }
  selection.value = { r1: payload.r, c1: payload.c, r2: payload.r, c2: payload.c }
}

function selectExtend(payload: { r: number; c: number }) {
  selection.value = normalizeRange({ r1: anchor.value.r, c1: anchor.value.c, r2: payload.r, c2: payload.c })
}

function commitEdit() {
  if (!editing.value || !template.value) return
  const current = editing.value
  editing.value = null
  template.value = setText(template.value, current.r, current.c, current.text)
}

function onEdit(payload: { r: number; c: number }) {
  if (!template.value) return
  const cell = template.value.cells[cellKey(payload.r, payload.c)]
  editing.value = { r: payload.r, c: payload.c, text: cell?.binding ? '' : cell?.text ?? '' }
}

function dropField(payload: { r: number; c: number; dataset: string; field: string }) {
  if (!template.value) return
  const binding: Binding = { dataset: payload.dataset, field: payload.field, expand: 'down' }
  template.value = setBinding(template.value, payload.r, payload.c, binding)
  anchor.value = { r: payload.r, c: payload.c }
  selection.value = { r1: payload.r, c1: payload.c, r2: payload.r, c2: payload.c }
}

function stylePatch(patch: Partial<CellStyle>) {
  changeTemplate((current) => patchStyle(current, selection.value, patch))
}

function toggleBold() {
  stylePatch({ bold: !nameCell.value?.style?.bold })
}

function toggleBorder() {
  stylePatch({ border: !nameCell.value?.style?.border })
}

function updateFocusText(text: string) {
  const pos = headerPos()
  changeTemplate((current) => setText(current, pos.r, pos.c, text))
}

const formulaText = computed(() => {
  if (columnCanvas.value && focusBand.value === 'title') return nameCell.value?.text ?? ''
  if (columnCanvas.value && focusBand.value === 'column') return displayText(valueCell.value)
  return displayText(focusCell.value)
})

function commitFormula(text: string) {
  const matched = text.trim().match(/^#\{([^.{}]+)\.([^{}]+)\}$/)
  if (matched) {
    const pos = dataPos()
    changeTemplate((current) => setBinding(current, pos.r, pos.c, {
      dataset: matched[1],
      field: matched[2],
      expand: valueCell.value?.binding?.expand ?? 'down',
    }))
    return
  }
  updateFocusText(text)
}

function insertRowAt(key: string) {
  changeTemplate((current) => insertRow(current, key === 'above' ? selection.value.r1 : selection.value.r2 + 1))
  clampSelection()
}

function insertColAt(key: string) {
  changeTemplate((current) => insertCol(current, key === 'left' ? selection.value.c1 : selection.value.c2 + 1))
  clampSelection()
}

function deleteSelection(key: string) {
  if (key === 'row') changeTemplate((current) => deleteRows(current, selection.value.r1, selection.value.r2))
  else changeTemplate((current) => deleteCols(current, selection.value.c1, selection.value.c2))
  clampSelection()
}

function updateBinding(patch: Partial<Binding>) {
  const pos = dataPos()
  const current = valueCell.value?.binding
  const binding: Binding = {
    dataset: patch.dataset ?? current?.dataset ?? '',
    field: patch.field ?? current?.field ?? '',
    expand: patch.expand ?? current?.expand ?? 'down',
  }
  if (!binding.dataset || !binding.field) {
    changeTemplate((template) => setBinding(template, pos.r, pos.c, binding.dataset || binding.field ? binding : null))
    return
  }
  changeTemplate((template) => setBinding(template, pos.r, pos.c, binding))
}

async function save() {
  if (!template.value) return
  commitEdit()
  const reportName = name.value.trim()
  if (!reportName) {
    showError(new Error('请填写报表名称'), '请填写报表名称')
    return
  }
  if (reportName.length > 128) {
    showError(new Error('报表名称不能超过 128 个字符'), '请填写报表名称')
    return
  }
  if (reportKind.value === 'board' && entryPath.value.trim() && !entryPath.value.trim().startsWith('/')) {
    showError(new Error('看板地址需要以 / 开头'), '看板地址不合法')
    return
  }
  error.value = ''
  try {
    const saved = await api.updateReport(id.value, {
      name: reportName,
      description: description.value,
      template: template.value,
      kind: reportKind.value,
      entryPath: reportKind.value === 'board' ? entryPath.value.trim() || null : null,
    })
    await applyLoaded(saved, false)
    notice.value = '已保存'
    if (route.query.new) await router.replace({ path: route.path, query: {} })
  } catch (err) {
    showError(err, '保存失败')
  }
}

async function preview() {
  await save()
  if (!error.value && !isBoardMode.value) await router.push(`/preview/${id.value}`)
}

async function savePresentation() {
  const reportName = name.value.trim()
  if (!reportName) {
    showError(new Error('请填写报表名称'), '请填写报表名称')
    return
  }
  if (reportKind.value === 'board' && entryPath.value.trim() && !entryPath.value.trim().startsWith('/')) {
    showError(new Error('看板地址需要以 / 开头'), '看板地址不合法')
    return
  }
  error.value = ''
  try {
    const saved = await api.updateReport(id.value, {
      name: reportName,
      description: description.value,
      kind: reportKind.value,
      entryPath: reportKind.value === 'board' ? entryPath.value.trim() || null : null,
    })
    await applyLoaded(saved, false)
    notice.value = '已保存'
  } catch (err) {
    showError(err, '保存失败')
  }
}

async function applyLoaded(report: Awaited<ReturnType<typeof api.getReport>>, fresh: boolean) {
  name.value = fresh && route.query.new === '1' ? '' : report.name
  description.value = report.description ?? ''
  reportKind.value = report.kind === 'board' ? 'board' : 'sheet'
  entryPath.value = report.entryPath ?? ''
  if (reportKind.value === 'board') {
    isBoardMode.value = true
    lockedBoard.value = boardHref(report)
    template.value = null
    tab.value = 'dataset'
    await loadCatalog()
    showCurrentReport()
    return
  }
  isBoardMode.value = false
  lockedBoard.value = null
  template.value = normalizeTemplate(report.template)
  if (bands.value?.simple) selectColumn(0)
  if (template.value.pivot) {
    pivotForm.value = { ...template.value.pivot }
    pivotChild.value = {
      row: template.value.pivot.rowFields?.[1] || '',
      col: template.value.pivot.colFields?.[1] || '',
    }
  }
}

async function loadCatalog() {
  datasources.value = await api.listDatasources()
  datasets.value = await api.listReportDatasets(id.value)
}

function resetSource() {
  sourceForm.value = { id: 0, name: '', jdbcUrl: '', username: 'root', password: '', driverClass: 'com.mysql.cj.jdbc.Driver' }
}

function resetDataset() {
  datasetForm.value = { id: 0, name: '', datasourceId: datasources.value[0]?.id ?? 0, sql: 'SELECT name, age, salary_money FROM demo', kind: 'sql' }
  trial.value = null
  extractedParams.value = null
}

async function saveSource() {
  error.value = ''
  notice.value = ''
  const payload: Record<string, string> = {
    name: sourceForm.value.name,
    jdbcUrl: sourceForm.value.jdbcUrl,
    username: sourceForm.value.username,
    driverClass: sourceForm.value.driverClass,
  }
  if (!sourceForm.value.id || sourceForm.value.password) payload.password = sourceForm.value.password
  try {
    if (sourceForm.value.id) await api.updateDatasource(sourceForm.value.id, payload)
    else await api.createDatasource({ ...payload, password: sourceForm.value.password })
    await loadCatalog()
    notice.value = '数据源已保存'
    resetSource()
  } catch (err) {
    showError(err, '保存数据源失败')
  }
}

function editSource(source: Datasource) {
  sourceForm.value = { ...source, password: '' }
}

async function testSource(sourceId?: number) {
  error.value = ''
  try {
    if (sourceId) await api.testDatasource(sourceId)
    else {
      await api.testDraft({
        jdbcUrl: sourceForm.value.jdbcUrl,
        username: sourceForm.value.username,
        password: sourceForm.value.password,
        driverClass: sourceForm.value.driverClass,
      })
    }
    notice.value = '连接成功'
  } catch (err) {
    showError(err, '连接失败')
  }
}

function resizeColumn(column: number, width: number) {
  if (!template.value) return
  template.value = setColWidth(template.value, column, width)
}

function updateRowHeight(height: number) {
  if (!template.value) return
  template.value = setRowHeights(template.value, selection.value.r1, selection.value.r2, height)
}

function onEditInput(text: string) {
  if (editing.value) editing.value.text = text
}

async function removeSource(sourceId: number) {
  if (!window.confirm('删除这个数据源？')) return
  try {
    await api.deleteDatasource(sourceId)
    await loadCatalog()
  } catch (err) {
    showError(err, '删除失败')
  }
}

async function saveDataset() {
  error.value = ''
  const payload = {
    name: datasetForm.value.name,
    datasourceId: datasetForm.value.kind === 'sql' ? Number(datasetForm.value.datasourceId) : null,
    sql: datasetForm.value.sql,
    kind: datasetForm.value.kind,
    reportId: id.value,
  }
  try {
    const saved = datasetForm.value.id
      ? await api.updateDataset(datasetForm.value.id, payload)
      : await api.createDataset(payload)
    datasetForm.value.id = saved.id
    await loadCatalog()
    notice.value = '数据集已保存'
    return true
  } catch (err) {
    showError(err, '保存数据集失败')
    return false
  }
}

async function runDataset(dataset: { id: number } = datasetForm.value) {
  error.value = ''
  trial.value = null
  try {
    const editingForm = !dataset.id || dataset.id === datasetForm.value.id
    if (editingForm && !(await saveDataset())) return
    const targetId = editingForm ? datasetForm.value.id : dataset.id
    if (!targetId) return
    const result = await api.runDataset(targetId)
    const found = datasets.value.find((item) => item.id === targetId)
    if (found) columns.value = { ...columns.value, [found.name]: result.columns }
    if (targetId === datasetForm.value.id) trial.value = result
    notice.value = result.truncated ? '只返回前 2000 行' : '字段已读取'
  } catch (err) {
    showError(err, '试运行失败')
  }
}

async function readParams() {
  error.value = ''
  try {
    if (!(await saveDataset())) return
    const found = datasets.value.find((item) => item.id === datasetForm.value.id)
    extractedParams.value = found?.params ? [...found.params] : []
    notice.value = extractedParams.value.length ? `已读取 ${extractedParams.value.length} 个参数` : '当前语句没有参数'
  } catch (err) {
    showError(err, '读取参数失败')
  }
}

function fillDataset(dataset: Dataset) {
  datasetForm.value = {
    id: dataset.id,
    name: dataset.name,
    datasourceId: dataset.datasourceId,
    sql: dataset.sql,
    kind: dataset.kind || 'sql',
  }
  trial.value = null
  extractedParams.value = null
}

function showCurrentReport() {
  const dataset = datasets.value[0]
  if (dataset) fillDataset(dataset)
  else resetDataset()
  const params = template.value?.params || []
  if (params[0]) chooseParam(params[0])
  else resetParam()
  const charts = template.value?.charts || []
  if (charts[0]) {
    editingChart.value = 0
    chartForm.value = { ...charts[0] }
    error.value = ''
  } else resetChart()
}

async function chooseDataset(dataset: Dataset) {
  fillDataset(dataset)
  if (!columns.value[dataset.name]) await runDataset(dataset)
}

async function removeDataset(datasetId: number) {
  if (!window.confirm('从当前报表移出这个数据集？如果没有其他报表使用，数据集也会删除。')) return
  try {
    await api.detachDataset(id.value, datasetId)
    await loadCatalog()
    if (datasetForm.value.id === datasetId) {
      const next = datasets.value[0]
      if (next) fillDataset(next)
      else resetDataset()
    }
  } catch (err) {
    showError(err, '移出失败')
  }
}

function resetParam() {
  editingParam.value = null
  paramForm.value = { name: '', label: '', type: 'text', defaultValue: '', options: '' }
}

function chooseParam(param: ReportParam) {
  editingParam.value = param.name
  paramForm.value = {
    name: param.name,
    label: param.label,
    type: param.type,
    defaultValue: param.defaultValue || '',
    options: param.options || '',
  }
  error.value = ''
}

function saveParam() {
  if (!template.value) return
  const name = paramForm.value.name.trim()
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,31}$/.test(name)) {
    showError(new Error('参数名需以字母或下划线开头'), '参数无效')
    return
  }
  const params = [...(template.value.params || [])]
  const current = editingParam.value == null ? -1 : params.findIndex((item) => item.name === editingParam.value)
  if (params.some((item, index) => item.name === name && index !== current)) {
    showError(new Error('参数名已存在'), '参数无效')
    return
  }
  const next = {
    name,
    label: paramForm.value.label.trim() || name,
    type: paramForm.value.type,
    defaultValue: paramForm.value.defaultValue?.trim() || '',
    options: paramForm.value.options?.trim() || '',
  }
  if (current >= 0) {
    params[current] = next
    editingParam.value = name
    notice.value = '参数已更新，记得保存报表'
  } else {
    if (params.length >= 20) {
      showError(new Error('查询参数最多 20 个'), '参数无效')
      return
    }
    params.push(next)
    editingParam.value = name
    notice.value = '参数已加入模板，记得保存报表'
  }
  template.value = { ...template.value, params }
  error.value = ''
}

function removeParam(name: string) {
  if (!template.value) return
  template.value = { ...template.value, params: (template.value.params || []).filter((item) => item.name !== name) }
  if (editingParam.value === name) resetParam()
}

async function loadChartFields(keepFields = false) {
  const dataset = datasets.value.find((item) => item.name === chartForm.value.dataset)
  if (!dataset) {
    showError(new Error('请先选择已保存的数据集'), '没有数据集')
    return
  }
  if (!keepFields) {
    chartForm.value.categoryField = ''
    chartForm.value.valueField = ''
  }
  await runDataset(dataset)
}

function resetChart() {
  editingChart.value = null
  chartForm.value = { title: '', type: 'bar', dataset: '', categoryField: '', valueField: '' }
}

async function chooseChart(chart: ReportChart, index: number) {
  editingChart.value = index
  chartForm.value = { ...chart }
  error.value = ''
  if (chart.dataset) await loadChartFields(true)
}

function saveChart() {
  if (!template.value) return
  const chart = {
    title: chartForm.value.title.trim() || chartForm.value.dataset,
    type: chartForm.value.type,
    dataset: chartForm.value.dataset.trim(),
    categoryField: chartForm.value.categoryField.trim(),
    valueField: chartForm.value.valueField.trim(),
  }
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(chart.dataset) || !chart.categoryField || !chart.valueField) {
    showError(new Error('请选择数据集、分类字段和数值字段'), '图表无效')
    return
  }
  const charts = [...(template.value.charts || [])]
  const current = editingChart.value
  if (current != null && current >= 0 && current < charts.length) {
    charts[current] = chart
    notice.value = '图表已更新，记得保存报表'
  } else {
    if (charts.length >= 8) {
      showError(new Error('图表最多 8 个'), '图表无效')
      return
    }
    charts.push(chart)
    editingChart.value = charts.length - 1
    chartForm.value = { ...chart }
    notice.value = '图表已加入模板，记得保存报表'
  }
  template.value = { ...template.value, charts }
  error.value = ''
}

function removeChart(index: number) {
  if (!template.value) return
  template.value = { ...template.value, charts: (template.value.charts || []).filter((_, item) => item !== index) }
  if (editingChart.value === index) resetChart()
  else if (editingChart.value != null && editingChart.value > index) editingChart.value -= 1
}

type PageKind = 'filter' | 'table' | 'chart'

function layoutOf(): PageKind[] {
  return normalizeLayout(template.value?.layout) as PageKind[]
}

function showBlock(kind: PageKind) {
  const list = layoutOf()
  if (!list.includes(kind) && template.value) template.value = { ...template.value, layout: [...list, kind] }
  if (kind === 'filter') focusFilter()
  else if (kind === 'chart') focusChart()
  else focusTable()
}

function removeBlock(kind: PageKind) {
  if (!template.value) return
  if (kind === 'table' && !window.confirm('从页面拿掉表格？列配置会保留，可以再加回来。')) return
  const layout = layoutOf().filter((item) => item !== kind)
  if (kind === 'filter') template.value = { ...template.value, layout, params: [] }
  else if (kind === 'chart') template.value = { ...template.value, layout, charts: [] }
  else template.value = { ...template.value, layout }
  if (pageBlock.value === kind) pageBlock.value = layout[0] || 'table'
}

function moveBlock(target: PageKind, event: DragEvent) {
  const kind = event.dataTransfer?.getData('application/x-report-block') as PageKind
  if (!kind || kind === target || !template.value) return
  const list = layoutOf()
  const from = list.indexOf(kind)
  const to = list.indexOf(target)
  if (from < 0 || to < 0) return
  list.splice(from, 1)
  list.splice(to, 0, kind)
  template.value = { ...template.value, layout: list }
  blockOver.value = null
}

function startBlockDrag(kind: PageKind, event: DragEvent) {
  event.dataTransfer?.setData('application/x-report-block', kind)
  event.dataTransfer?.setData('text/plain', kind)
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}

function startChartDrag(index: number, event: DragEvent) {
  event.dataTransfer?.setData('application/x-chart-index', String(index))
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}

function dropChartCard(target: number, event: DragEvent) {
  if (!template.value) return
  const raw = event.dataTransfer?.getData('application/x-chart-index')
  if (raw == null || raw === '') return
  const from = Number(raw)
  const charts = [...(template.value.charts || [])]
  if (!charts[from] || from === target) return
  const [chart] = charts.splice(from, 1)
  charts.splice(target, 0, chart)
  template.value = { ...template.value, charts }
  editingChart.value = target
  blockOver.value = null
}

function focusTable() {
  pageBlock.value = 'table'
  if (bands.value?.simple && focusBand.value === 'cell') selectColumn(anchor.value.c)
}

function focusFilter(name?: string) {
  pageBlock.value = 'filter'
  const params = template.value?.params || []
  if (name) {
    const current = params.find((item) => item.name === name)
    if (current) chooseParam(current)
    else resetParam()
    return
  }
  if (editingParam.value && params.some((item) => item.name === editingParam.value)) return
  if (params[0]) chooseParam(params[0])
  else resetParam()
}

function startFilter() {
  pageBlock.value = 'filter'
  resetParam()
}

function focusChart(index?: number) {
  pageBlock.value = 'chart'
  const charts = template.value?.charts || []
  const current = index ?? editingChart.value
  if (current != null && charts[current]) {
    void chooseChart(charts[current], current)
    return
  }
  if (index == null && charts[0]) {
    void chooseChart(charts[0], 0)
    return
  }
  resetChart()
  if (datasets.value[0]) chartForm.value.dataset = datasets.value[0].name
}

function dropOnChart(index: number, slot: 'category' | 'value', event: DragEvent) {
  if (!template.value) return
  const raw = event.dataTransfer?.getData('application/json')
  if (!raw) return
  const payload = JSON.parse(raw) as { dataset: string; field: string }
  if (!payload.field) return
  const charts = [...(template.value.charts || [])]
  const chart = charts[index]
  if (!chart) return
  charts[index] = {
    ...chart,
    dataset: payload.dataset || chart.dataset,
    categoryField: slot === 'category' ? payload.field : chart.categoryField,
    valueField: slot === 'value' ? payload.field : chart.valueField,
  }
  template.value = { ...template.value, charts }
  void chooseChart(charts[index], index)
  pageBlock.value = 'chart'
}

function setGroupField(field: string) {
  if (!template.value) return
  const trimmed = field.trim()
  if (!trimmed) {
    const next = { ...template.value }
    delete next.group
    template.value = next
    return
  }
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(trimmed)) {
    showError(new Error('分组字段需以字母或下划线开头'), '分组无效')
    return
  }
  template.value = {
    ...template.value,
    group: {
      field: trimmed,
      fields: template.value.group?.fields?.length ? [trimmed, ...template.value.group.fields.slice(1)] : [trimmed],
      subtotal: template.value.group?.subtotal !== false,
      total: template.value.group?.total !== false,
      subtotalLabel: '小计',
      totalLabel: '合计',
    },
  }
  error.value = ''
}

function setGroupChild(field: string) {
  if (!template.value?.group?.field) return
  const trimmed = field.trim()
  if (trimmed && !/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(trimmed)) {
    showError(new Error('下级分组字段无效'), '分组无效')
    return
  }
  const fields = trimmed ? [template.value.group.field, trimmed] : [template.value.group.field]
  template.value = { ...template.value, group: { ...template.value.group, fields } }
  error.value = ''
}

function setGroupFlag(flag: 'subtotal' | 'total', enabled: boolean) {
  if (!template.value?.group?.field) return
  template.value = { ...template.value, group: { ...template.value.group, [flag]: enabled } }
}

function chartTypeLabel(type: string) {
  if (type === 'line') return '折线图'
  if (type === 'pie') return '饼图'
  return '柱状图'
}

function onDragStart(dataset: string, field: string, event: DragEvent) {
  event.dataTransfer?.setData('application/json', JSON.stringify({ dataset, field }))
  event.dataTransfer?.setData('text/plain', `${dataset}.${field}`)
}

function onKey(event: KeyboardEvent) {
  const tag = (event.target as HTMLElement).tagName
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault()
    void save()
    return
  }
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c' && focusCell.value?.style) {
    formatClipboard.value = { ...focusCell.value.style }
    notice.value = '已复制单元格格式'
    return
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v' && formatClipboard.value && template.value) {
    event.preventDefault()
    template.value = patchStyle(template.value, selection.value, formatClipboard.value)
    notice.value = '已粘贴单元格格式'
    return
  }
  if (event.key === 'Delete' && template.value) {
    template.value = clearContent(template.value, selection.value)
  }
}

function setFreeze(kind: 'freezeRows' | 'freezeCols', value: number) {
  if (!template.value) return
  template.value = { ...template.value, [kind]: Math.max(0, Math.min(8, Math.round(value) || 0)) }
}

function setKind(kind: Cell['kind']) {
  if (!template.value) return
  const pos = dataPos()
  template.value = setCellFields(template.value, pos.r, pos.c, { kind: !kind || kind === 'text' ? undefined : kind })
}

function setDict(name: string) {
  if (!template.value) return
  const pos = dataPos()
  template.value = setCellFields(template.value, pos.r, pos.c, { dict: name || undefined })
}

function setDecimals(raw: string) {
  const pos = dataPos()
  changeTemplate((current) => patchStyle(current, { r1: pos.r, c1: pos.c, r2: pos.r, c2: pos.c }, {
    decimals: raw === '' ? undefined : Number(raw),
  }))
}

function setImage(image: string) {
  const pos = dataPos()
  changeTemplate((current) => patchStyle(current, { r1: pos.r, c1: pos.c, r2: pos.r, c2: pos.c }, { image }))
}

function addRule() {
  if (!template.value || !ruleForm.value.value.trim()) return
  const pos = dataPos()
  const current = template.value.cells[cellKey(pos.r, pos.c)]
  const rules = [...(current?.rules || []), { ...ruleForm.value, value: ruleForm.value.value.trim() }].slice(0, 4)
  template.value = setCellFields(template.value, pos.r, pos.c, { rules })
}

function addDict() {
  if (!template.value) return
  const name = dictForm.value.name.trim()
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,31}$/.test(name)) {
    showError(new Error('字典名需以字母或下划线开头'), '字典无效')
    return
  }
  const items = dictForm.value.lines.split('\n').map((line) => {
    const [value, label] = line.split('=')
    return { value: (value || '').trim(), label: (label || value || '').trim() }
  }).filter((item) => item.value)
  if (!items.length) {
    showError(new Error('每行写成 原值=显示值'), '字典无效')
    return
  }
  const dicts = (template.value.dicts || []).filter((dict) => dict.name !== name)
  dicts.push({ name, items })
  template.value = { ...template.value, dicts }
  dictForm.value = { name: '', lines: '' }
  notice.value = '字典已加入模板，记得保存报表'
}

function applyPivot() {
  if (!template.value) return
  const pos = dataPos()
  const pivot = { ...pivotForm.value, row: pos.r, col: pos.c }
  if (!pivot.dataset || !pivot.rowField || !pivot.colField || !pivot.valueField) {
    showError(new Error('交叉表需要数据集和三个字段'), '交叉表无效')
    return
  }
  const rowFields = [pivot.rowField.trim()]
  const colFields = [pivot.colField.trim()]
  if (pivotChild.value.row.trim()) rowFields.push(pivotChild.value.row.trim())
  if (pivotChild.value.col.trim()) colFields.push(pivotChild.value.col.trim())
  template.value = { ...template.value, pivot: { ...pivot, rowFields, colFields } }
  notice.value = '交叉表已放在当前单元格，记得保存报表'
}

function clearPivot() {
  if (!template.value) return
  const next = { ...template.value }
  delete next.pivot
  template.value = next
}

function applyLink() {
  if (!template.value) return
  const link = { ...linkForm.value }
  if (!link.masterDataset || !link.masterField || !link.detailDataset || !link.detailField) {
    showError(new Error('主从需要主表、明细和各自的关联字段'), '主从无效')
    return
  }
  template.value = { ...template.value, link }
  notice.value = '主从表已设置。主表行的下一行放明细，并都使用向下扩展。'
}

function clearLink() {
  if (!template.value) return
  const next = { ...template.value }
  delete next.link
  template.value = next
}

async function showTables() {
  if (!sourceForm.value.id) {
    showError(new Error('先保存数据源'), '没有数据源')
    return
  }
  try {
    tables.value = await api.listTables(sourceForm.value.id)
    tableColumns.value = []
    notice.value = `读取到 ${tables.value.length} 张表`
  } catch (err) {
    showError(err, '读取表清单失败')
  }
}

async function showTableColumns(table: string) {
  if (!sourceForm.value.id) return
  try {
    tableColumns.value = await api.listColumns(sourceForm.value.id, table)
    if (!datasetForm.value.id) {
      datasetForm.value.sql = `SELECT * FROM ${table}`
      datasetForm.value.kind = 'sql'
      datasetForm.value.datasourceId = sourceForm.value.id
    }
    notice.value = `${table} 有 ${tableColumns.value.length} 个字段`
  } catch (err) {
    showError(err, '读取字段失败')
  }
}

function openBoard() {
  if (lockedBoard.value) window.location.href = lockedBoard.value
}

function paramTypeLabel(type: string) {
  if (type === 'number') return '数字'
  if (type === 'date') return '日期'
  if (type === 'select') return '下拉'
  if (type === 'range') return '范围'
  return '文本'
}

onMounted(async () => {
  window.addEventListener('keydown', onKey)
  try {
    const report = await api.getReport(id.value)
    await applyLoaded(report, true)
    if (!isBoardMode.value) {
      await loadCatalog()
      showCurrentReport()
    }
  } catch (err) {
    showError(err, '加载报表失败')
  }
})

onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="page">
    <Teleport defer to="#workspace-actions">
      <input class="title-input" v-model="name" placeholder="报表名称" aria-label="报表名称" />
      <select class="kind-select" v-model="reportKind" aria-label="类型">
        <option value="sheet">普通报表</option>
        <option value="board">可视化看板</option>
      </select>
      <input v-if="reportKind === 'board'" class="path-input" v-model="entryPath" placeholder="看板地址，例如 /mps" aria-label="看板地址" />
      <span class="spacer"></span>
      <div class="bar-actions">
        <template v-if="isBoardMode">
          <button type="button" class="quiet" @click="savePresentation">保存</button>
          <button class="primary" type="button" :disabled="!lockedBoard" @click="openBoard">打开看板</button>
        </template>
        <template v-else>
          <button type="button" class="quiet" @click="save">保存</button>
          <button class="primary" type="button" @click="preview">预览</button>
        </template>
      </div>
    </Teleport>
    <p v-if="error" class="banner">{{ error }}</p>
    <p v-else-if="notice" class="banner ok">{{ notice }}</p>
    <div v-if="isBoardMode || template" class="designer-body" :class="{ 'catalog-only': isBoardMode }">
      <aside class="side">
        <div v-if="isBoardMode" class="tabs">
          <button :class="{ active: tab === 'dataset' }" @click="tab = 'dataset'">数据集</button>
          <button :class="{ active: tab === 'source' }" @click="tab = 'source'">数据源</button>
          <button v-if="!isBoardMode" :class="{ active: tab === 'param' }" @click="tab = 'param'">参数</button>
          <button v-if="!isBoardMode" :class="{ active: tab === 'chart' }" @click="tab = 'chart'">图表</button>
        </div>
        <form v-if="isBoardMode && tab === 'source'" class="form" @submit.prevent="saveSource">
          <div class="field-grid">
            <label>名称<input v-model="sourceForm.name" /></label>
            <label>用户名<input v-model="sourceForm.username" /></label>
            <label class="span-2">JDBC 地址<input v-model="sourceForm.jdbcUrl" placeholder="jdbc:mysql://127.0.0.1:3306/jimureport?useSSL=false&characterEncoding=UTF-8&serverTimezone=Asia/Shanghai" /></label>
            <label>密码<input v-model="sourceForm.password" type="password" placeholder="留空则保持原密码" /></label>
            <label>驱动<input v-model="sourceForm.driverClass" /></label>
            <div class="inline form-actions span-2">
              <button class="primary">保存</button>
              <button type="button" @click="testSource(sourceForm.id || undefined)">测试连接</button>
              <button type="button" @click="showTables">表清单</button>
              <button type="button" @click="resetSource">新建</button>
            </div>
          </div>
          <div v-if="tables.length" class="chips">
            <button v-for="table in tables" :key="table" type="button" class="chip" @click="showTableColumns(table)">{{ table }}</button>
          </div>
          <p v-if="tableColumns.length" class="help">{{ tableColumns.join(', ') }}。新建数据集时，点表名会把 SELECT * FROM 表名 填进 SQL。</p>
          <div class="card-list">
            <div v-for="source in datasources" :key="source.id" class="card" :class="{ selected: source.id === sourceForm.id }" @click="editSource(source)">
              <b>{{ source.name }}</b>
              <span class="muted">{{ source.username }}</span>
              <div class="inline">
                <button type="button" @click.stop="testSource(source.id)">测试</button>
                <button type="button" class="danger" @click.stop="removeSource(source.id)">删除</button>
              </div>
            </div>
          </div>
        </form>
        <form v-else-if="!isBoardMode || tab === 'dataset'" class="form" @submit.prevent="saveDataset">
          <div v-if="!isBoardMode" class="block-nav">
            <button type="button" :class="{ active: pageBlock === 'filter' }" @click="showBlock('filter')">筛选</button>
            <button type="button" :class="{ active: pageBlock === 'table' }" @click="showBlock('table')">表格</button>
            <button type="button" :class="{ active: pageBlock === 'chart' }" @click="showBlock('chart')">图表</button>
          </div>
          <div class="palette">
            <p class="palette-hint">{{ isBoardMode ? '把字段拖进中间的画布' : '把字段拖到表格列上，或拖到图表的分类和数值上' }}</p>
            <div v-for="dataset in datasets" :key="dataset.id" class="palette-group">
              <button type="button" class="palette-title" :class="{ on: dataset.id === datasetForm.id }" @click="chooseDataset(dataset)">{{ dataset.name }}</button>
              <div class="palette-grid">
                <span v-for="field in columns[dataset.name] || []" :key="field" class="palette-item" draggable="true" @dragstart.stop="onDragStart(dataset.name, field, $event)">{{ field }}</span>
              </div>
              <button v-if="!(columns[dataset.name] || []).length" type="button" @click="runDataset(dataset)">读取字段</button>
            </div>
          </div>
          <details class="editor-fold">
            <summary>编辑数据集</summary>
          <p class="help">新建的数据集保存在当前报表下。SQL 用 :参数名。读取字段会先保存当前语句。</p>
          <label>名称<input v-model="datasetForm.name" placeholder="staff" /></label>
          <label>类型
            <select v-model="datasetForm.kind">
              <option value="sql">SQL</option>
              <option value="api">接口</option>
              <option value="csv">CSV</option>
              <option value="bean">JavaBean</option>
            </select>
          </label>
          <label v-if="datasetForm.kind === 'sql'">数据源
            <select v-model.number="datasetForm.datasourceId">
              <option :value="0" disabled>请选择</option>
              <option v-for="source in datasources" :key="source.id" :value="source.id">{{ source.name }}</option>
            </select>
          </label>
          <label>{{ datasetForm.kind === 'sql' ? 'SQL' : datasetForm.kind === 'api' ? '接口地址' : datasetForm.kind === 'csv' ? 'CSV 内容' : 'Bean 名称' }}
            <textarea v-model="datasetForm.sql" />
          </label>
          <div class="inline">
            <button class="primary">保存</button>
            <button type="button" @click="runDataset()">读取字段</button>
            <button type="button" @click="readParams">读取参数</button>
            <button type="button" @click="resetDataset">新建</button>
          </div>
          <div v-if="extractedParams" class="chips">
            <span v-if="!extractedParams.length" class="muted">当前语句没有参数</span>
            <span v-for="name in extractedParams" :key="name" class="chip">:{{ name }}</span>
          </div>
          <div v-if="columns[datasetForm.name]?.length" class="chips">
            <span v-for="field in columns[datasetForm.name]" :key="field" class="chip" draggable="true" @dragstart="onDragStart(datasetForm.name, field, $event)">{{ field }}</span>
          </div>
          <div v-if="trial" class="trial">
            <table class="table">
              <thead>
                <tr><th v-for="column in trial.columns" :key="column">{{ column }}</th></tr>
              </thead>
              <tbody>
                <tr v-for="(row, index) in trial.rows.slice(0, 8)" :key="index">
                  <td v-for="column in trial.columns" :key="column">{{ row[column] ?? '' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="card-list">
            <div v-for="dataset in datasets" :key="dataset.id" class="card" :class="{ selected: dataset.id === datasetForm.id }" @click="chooseDataset(dataset)">
              <b>{{ dataset.name }}</b>
              <span class="muted">{{ dataset.kind && dataset.kind !== 'sql' ? dataset.kind : dataset.datasourceName }}</span>
              <button type="button" class="danger" @click.stop="removeDataset(dataset.id)">移出</button>
            </div>
          </div>
          </details>
        </form>
        <form v-else-if="isBoardMode && tab === 'param'" class="form" @submit.prevent="saveParam">
          <p class="help">参数名对应 SQL 里的 :参数名。点下面的卡片可以修改。预览时留空会使用默认值；默认值也留空则按 NULL 查询。改完要点上方的保存。</p>
          <label>参数名<input v-model="paramForm.name" placeholder="minAge" /></label>
          <label>显示名<input v-model="paramForm.label" placeholder="最小年龄" /></label>
          <label>类型
            <select v-model="paramForm.type">
              <option value="text">文本</option>
              <option value="number">数字</option>
              <option value="date">日期</option>
              <option value="select">下拉</option>
              <option value="range">范围</option>
            </select>
          </label>
          <label v-if="paramForm.type === 'select'">选项<textarea v-model="paramForm.options" placeholder="一行一个，或用逗号分隔" /></label>
          <label>默认值<input v-model="paramForm.defaultValue" :placeholder="paramForm.type === 'range' ? '起,止' : ''" /></label>
          <div class="inline">
            <button class="primary">{{ editingParam ? '保存修改' : '添加参数' }}</button>
            <button type="button" @click="resetParam">新建</button>
          </div>
          <div class="card-list">
            <div v-for="param in template?.params || []" :key="param.name" class="card" :class="{ selected: editingParam === param.name }" @click="chooseParam(param)">
              <b>:{{ param.name }}</b>
              <span class="muted">{{ param.label }} · {{ paramTypeLabel(param.type) }}<template v-if="param.defaultValue"> · 默认 {{ param.defaultValue }}</template></span>
              <button type="button" class="danger" @click.stop="removeParam(param.name)">删除</button>
            </div>
          </div>
        </form>
        <form v-else-if="isBoardMode && tab === 'chart'" class="form" @submit.prevent="saveChart">
          <p class="help">图表使用数据集的查询结果。点下面的卡片可以修改。分类字段做横轴或扇区，数值字段做高度或占比。柱状图、折线图最多 50 项，饼图最多 30 项。</p>
          <label>标题<input v-model="chartForm.title" placeholder="工资分布" /></label>
          <label>类型
            <select v-model="chartForm.type">
              <option value="bar">柱状图</option>
              <option value="line">折线图</option>
              <option value="pie">饼图</option>
            </select>
          </label>
          <label>数据集
            <select v-model="chartForm.dataset" @change="loadChartFields(false)">
              <option value="" disabled>请选择</option>
              <option v-for="dataset in datasets" :key="dataset.id" :value="dataset.name">{{ dataset.name }}</option>
            </select>
          </label>
          <label>分类字段
            <select v-if="(columns[chartForm.dataset] || []).length" v-model="chartForm.categoryField">
              <option value="" disabled>请选择</option>
              <option v-for="field in columns[chartForm.dataset]" :key="field" :value="field">{{ field }}</option>
            </select>
            <input v-else v-model="chartForm.categoryField" placeholder="name" />
          </label>
          <label>数值字段
            <select v-if="(columns[chartForm.dataset] || []).length" v-model="chartForm.valueField">
              <option value="" disabled>请选择</option>
              <option v-for="field in columns[chartForm.dataset]" :key="field" :value="field">{{ field }}</option>
            </select>
            <input v-else v-model="chartForm.valueField" placeholder="salary_money" />
          </label>
          <div class="inline">
            <button class="primary">{{ editingChart != null ? '保存修改' : '添加图表' }}</button>
            <button type="button" @click="loadChartFields(false)">读取字段</button>
            <button type="button" @click="resetChart">新建</button>
          </div>
          <div class="card-list">
            <div v-for="(chart, index) in template?.charts || []" :key="`${chart.title}-${index}`" class="card" :class="{ selected: editingChart === index }" @click="chooseChart(chart, index)">
              <b>{{ chart.title }}</b>
              <span class="muted">{{ chartTypeLabel(chart.type) }} · {{ chart.dataset }}.{{ chart.categoryField }} / {{ chart.valueField }}</span>
              <button type="button" class="danger" @click.stop="removeChart(index)">删除</button>
            </div>
          </div>
        </form>
        <form v-if="!isBoardMode" class="form" @submit.prevent="saveSource">
          <details class="editor-fold">
            <summary>数据源</summary>
            <label>名称<input v-model="sourceForm.name" /></label>
            <label>用户名<input v-model="sourceForm.username" /></label>
            <label>JDBC 地址<input v-model="sourceForm.jdbcUrl" placeholder="jdbc:mysql://127.0.0.1:3306/demo" /></label>
            <label>密码<input v-model="sourceForm.password" type="password" placeholder="留空则保持原密码" /></label>
            <label>驱动<input v-model="sourceForm.driverClass" /></label>
            <div class="inline form-actions">
              <button class="primary">保存</button>
              <button type="button" @click="testSource(sourceForm.id || undefined)">测试连接</button>
              <button type="button" @click="resetSource">新建</button>
            </div>
            <div class="card-list">
              <div v-for="source in datasources" :key="source.id" class="card" :class="{ selected: source.id === sourceForm.id }" @click="editSource(source)">
                <b>{{ source.name }}</b>
                <span class="muted">{{ source.username }}</span>
                <button type="button" class="danger" @click.stop="removeSource(source.id)">删除</button>
              </div>
            </div>
          </details>
        </form>
      </aside>
      <section v-if="!isBoardMode && template" class="stage canvas-shell">
        <header class="canvas-bar">
          <div class="canvas-path" v-if="pageBlock === 'filter'">筛选<span>/</span><b>{{ editingParam ? (paramForm.label || paramForm.name) : '新建' }}</b></div>
          <div class="canvas-path" v-else-if="pageBlock === 'chart'">图表<span>/</span><b>{{ chartForm.title || '新建' }}</b></div>
          <div class="canvas-path" v-else>表格<span>/</span><b>{{ canvasLabel }}</b></div>
        <div v-if="pageBlock === 'table'" class="toolbar">
          <div v-if="columnCanvas" class="tool-group">
            <button type="button" @click="addColumn">添加列</button>
            <button type="button" @click="removeColumn">删除列</button>
          </div>
          <div v-if="!columnCanvas" class="tool-group">
            <button type="button" @click="changeTemplate((current) => mergeSelection(current, selection))">合并</button>
            <button type="button" @click="changeTemplate((current) => unmergeSelection(current, selection))">拆分</button>
          </div>
          <div v-if="!columnCanvas" class="tool-group">
            <n-dropdown trigger="click" :options="[{ label: '在上方插入', key: 'above' }, { label: '在下方插入', key: 'below' }]" @select="insertRowAt">
              <button type="button">插入行</button>
            </n-dropdown>
            <n-dropdown trigger="click" :options="[{ label: '在左侧插入', key: 'left' }, { label: '在右侧插入', key: 'right' }]" @select="insertColAt">
              <button type="button">插入列</button>
            </n-dropdown>
            <n-dropdown trigger="click" :options="[{ label: '删除行', key: 'row' }, { label: '删除列', key: 'col' }]" @select="deleteSelection">
              <button type="button">删除</button>
            </n-dropdown>
          </div>
          <div class="tool-group">
            <button type="button" :class="{ active: nameCell?.style?.bold }" @click="toggleBold">B</button>
            <button type="button" :class="{ active: nameCell?.style?.border }" @click="toggleBorder">边框</button>
            <button type="button" :class="{ active: (nameCell?.style?.align ?? 'left') === 'left' }" @click="stylePatch({ align: 'left' })">左</button>
            <button type="button" :class="{ active: nameCell?.style?.align === 'center' }" @click="stylePatch({ align: 'center' })">中</button>
            <button type="button" :class="{ active: nameCell?.style?.align === 'right' }" @click="stylePatch({ align: 'right' })">右</button>
            <n-dropdown trigger="click" :options="[{ label: '顶端对齐', key: 'top' }, { label: '垂直居中', key: 'middle' }, { label: '底端对齐', key: 'bottom' }]" @select="(key: string) => stylePatch({ valign: key as 'top' | 'middle' | 'bottom' })">
              <button type="button">垂直</button>
            </n-dropdown>
            <button type="button" :class="{ active: nameCell?.style?.wrap }" @click="stylePatch({ wrap: !nameCell?.style?.wrap })">换行</button>
          </div>
          <div v-if="columnCanvas" class="tool-group">
            <label class="mini">列宽<input type="number" min="48" max="480" :value="template.colWidths[anchor.c]" @change="resizeColumn(anchor.c, Number(($event.target as HTMLInputElement).value))" /></label>
          </div>
          <div v-else class="tool-group">
            <label class="mini">冻结行<input type="number" min="0" max="8" :value="template.freezeRows || 0" @change="setFreeze('freezeRows', Number(($event.target as HTMLInputElement).value))" /></label>
            <label class="mini">冻结列<input type="number" min="0" max="8" :value="template.freezeCols || 0" @change="setFreeze('freezeCols', Number(($event.target as HTMLInputElement).value))" /></label>
          </div>
        </div>
        </header>
        <div v-if="pageBlock === 'table'" class="formula-bar">
          <b>{{ canvasLabel }}</b>
          <span class="fx">fx</span>
          <input :value="formulaText" aria-label="单元格内容" @change="commitFormula(($event.target as HTMLInputElement).value)" />
        </div>
        <div class="canvas-page report-page">
        <template v-for="kind in layoutOf()" :key="kind">
        <section v-if="kind === 'filter'" class="page-block" :class="{ selected: pageBlock === 'filter', over: blockOver === 'filter' }" @click="focusFilter()" @dragover.prevent="blockOver = 'filter'" @dragleave="blockOver = null" @drop.prevent="moveBlock('filter', $event)">
          <header class="block-bar" draggable="true" @dragstart.stop="startBlockDrag('filter', $event)">
            <span class="drag-grip" aria-hidden="true">⠿</span>
            <span>筛选</span>
            <button type="button" @click.stop="removeBlock('filter')">删除</button>
          </header>
          <div class="page-row">
            <button v-for="param in template.params || []" :key="param.name" type="button" class="page-chip" :class="{ selected: pageBlock === 'filter' && editingParam === param.name }" @click.stop="focusFilter(param.name)">
              {{ param.label || param.name }}
              <span @click.stop="removeParam(param.name)">×</span>
            </button>
            <button type="button" class="page-add" @click.stop="startFilter">添加筛选</button>
          </div>
        </section>
        <section v-else-if="kind === 'table'" class="page-block table-block" :class="{ selected: pageBlock === 'table', over: blockOver === 'table' }" @click="focusTable()" @dragover.prevent="blockOver = 'table'" @dragleave="blockOver = null" @drop.prevent="moveBlock('table', $event)">
          <header class="block-bar" draggable="true" @dragstart.stop="startBlockDrag('table', $event)">
            <span class="drag-grip" aria-hidden="true">⠿</span>
            <span>表格</span>
            <button type="button" @click.stop="removeBlock('table')">删除</button>
          </header>
        <ColumnCanvas
          v-if="columnCanvas && bands"
          :template="template"
          :title-row="bands.title"
          :header-row="bands.header"
          :detail-row="bands.detail"
          :selected-col="anchor.c"
          :title-selected="focusBand === 'title'"
          @select-column="selectColumn"
          @select-title="selectTitle"
          @drop-field="dropOnColumn"
          @resize-col="resizeColumn($event.c, $event.width)"
          @add-column="addColumn"
        />
        <GridView
          v-else
          :template="template"
          :selection="selection"
          :editing="editing"
          @select-start="selectStart"
          @select-extend="selectExtend"
          @edit="onEdit"
          @edit-input="onEditInput"
          @commit-edit="commitEdit"
          @cancel-edit="editing = null"
          @drop-field="dropField"
          @resize-col="resizeColumn($event.c, $event.width)"
        />
        </section>
        <section v-else class="page-block" :class="{ selected: pageBlock === 'chart', over: blockOver === 'chart' }" @dragover.prevent="blockOver = 'chart'" @dragleave="blockOver = null" @drop.prevent="moveBlock('chart', $event)">
          <header class="block-bar" draggable="true" @dragstart.stop="startBlockDrag('chart', $event)">
            <span class="drag-grip" aria-hidden="true">⠿</span>
            <span>图表</span>
            <button type="button" @click.stop="removeBlock('chart')">删除</button>
          </header>
          <div class="page-charts">
            <article v-for="(chart, index) in template.charts || []" :key="`${chart.title}-${index}`" class="chart-block" draggable="true" :class="{ selected: pageBlock === 'chart' && editingChart === index }" @click="focusChart(index)" @dragstart.stop="startChartDrag(index, $event)" @dragover.prevent @drop.stop.prevent="dropChartCard(index, $event)">
              <b>{{ chart.title || '未命名图表' }}</b>
              <button type="button" class="chip-x" @click.stop="removeChart(index)">删除</button>
              <span>{{ chartTypeLabel(chart.type) }}</span>
              <div class="chart-slots">
                <button type="button" @dragover.prevent @drop.prevent="dropOnChart(index, 'category', $event)">分类 {{ chart.categoryField || '拖入字段' }}</button>
                <button type="button" @dragover.prevent @drop.prevent="dropOnChart(index, 'value', $event)">数值 {{ chart.valueField || '拖入字段' }}</button>
              </div>
            </article>
            <button type="button" class="page-add" @click="focusChart(-1)">添加图表</button>
          </div>
        </section>
        </template>
        </div>
      </section>
      <aside v-if="!isBoardMode && template" class="props">
        <form v-if="pageBlock === 'chart'" class="form" @submit.prevent="saveChart">
          <p class="prop-caption"><b>图表 {{ chartForm.title || '新建' }}</b></p>
          <label>标题<input v-model="chartForm.title" placeholder="区域金额" /></label>
          <label>类型
            <select v-model="chartForm.type">
              <option value="bar">柱状图</option>
              <option value="line">折线图</option>
              <option value="pie">饼图</option>
            </select>
          </label>
          <label>数据集
            <select v-model="chartForm.dataset" @change="loadChartFields(false)">
              <option value="" disabled>请选择</option>
              <option v-for="dataset in datasets" :key="dataset.id" :value="dataset.name">{{ dataset.name }}</option>
            </select>
          </label>
          <label>分类字段
            <select v-if="(columns[chartForm.dataset] || []).length" v-model="chartForm.categoryField">
              <option value="" disabled>请选择</option>
              <option v-for="field in columns[chartForm.dataset]" :key="field" :value="field">{{ field }}</option>
            </select>
            <input v-else v-model="chartForm.categoryField" placeholder="region" />
          </label>
          <label>数值字段
            <select v-if="(columns[chartForm.dataset] || []).length" v-model="chartForm.valueField">
              <option value="" disabled>请选择</option>
              <option v-for="field in columns[chartForm.dataset]" :key="field" :value="field">{{ field }}</option>
            </select>
            <input v-else v-model="chartForm.valueField" placeholder="amount" />
          </label>
          <div class="inline">
            <button class="primary">{{ editingChart != null ? '保存修改' : '添加图表' }}</button>
            <button v-if="editingChart != null" type="button" class="danger" @click="removeChart(editingChart)">删除</button>
          </div>
          <p class="help">分类字段做横轴，数值字段做高度。也可以把左侧字段拖到图表上。</p>
        </form>
        <form v-else-if="pageBlock === 'filter'" class="form" @submit.prevent="saveParam">
          <p class="prop-caption"><b>筛选 {{ editingParam ? (paramForm.label || paramForm.name) : '新建' }}</b></p>
          <label>参数名<input v-model="paramForm.name" placeholder="month" /></label>
          <label>显示名<input v-model="paramForm.label" placeholder="月份" /></label>
          <label>类型
            <select v-model="paramForm.type">
              <option value="text">文本</option>
              <option value="number">数字</option>
              <option value="date">日期</option>
              <option value="select">下拉</option>
              <option value="range">范围</option>
            </select>
          </label>
          <label v-if="paramForm.type === 'select'">选项<textarea v-model="paramForm.options" placeholder="一行一个，或用逗号分隔" /></label>
          <label>默认值<input v-model="paramForm.defaultValue" :placeholder="paramForm.type === 'range' ? '起,止' : ''" /></label>
          <div class="inline">
            <button class="primary">{{ editingParam ? '保存修改' : '添加筛选' }}</button>
            <button v-if="editingParam" type="button" class="danger" @click="removeParam(editingParam)">删除</button>
          </div>
          <p class="help">参数名对应 SQL 里的 :参数名。预览时显示在表格上方。</p>
        </form>
        <template v-else>
        <div class="prop-tabs" role="tablist">
          <button type="button" :class="{ active: propTab === 'content' }" @click="propTab = 'content'">内容</button>
          <button type="button" :class="{ active: propTab === 'look' }" @click="propTab = 'look'">外观</button>
          <button type="button" :class="{ active: propTab === 'data' }" @click="propTab = 'data'">数据</button>
        </div>
        <p class="prop-caption"><b>{{ inspectorCaption }}</b></p>
        <div v-show="propTab === 'content'" class="form">
          <label>{{ textLabel }}
            <input :value="nameCell?.binding ? '' : nameCell?.text ?? ''" @change="updateFocusText(($event.target as HTMLInputElement).value)" />
          </label>
          <label>内容
            <select :value="valueCell?.kind || 'text'" @change="setKind(($event.target as HTMLSelectElement).value as Cell['kind'])">
              <option value="text">文本</option>
              <option value="image">图片</option>
              <option value="qrcode">二维码</option>
              <option value="barcode">条码</option>
              <option value="chart">单元格图表</option>
            </select>
          </label>
          <label>字典
            <select :value="valueCell?.dict || ''" @change="setDict(($event.target as HTMLSelectElement).value)">
              <option value="">无</option>
              <option v-for="dict in template.dicts || []" :key="dict.name" :value="dict.name">{{ dict.name }}</option>
            </select>
          </label>
        </div>
        <div v-show="propTab === 'look'" class="form">
          <label>字号
            <select :value="nameCell?.style?.fontSize ?? 12" @change="stylePatch({ fontSize: Number(($event.target as HTMLSelectElement).value) })">
              <option v-for="size in [12, 14, 16, 18, 20, 24]" :key="size" :value="size">{{ size }}</option>
            </select>
          </label>
          <label>字体色
            <span class="color-row"><input type="color" :value="nameCell?.style?.color || '#111827'" @input="stylePatch({ color: ($event.target as HTMLInputElement).value })" /></span>
          </label>
          <label>背景色
            <span class="color-row">
              <input type="color" :value="nameCell?.style?.background || '#ffffff'" @input="stylePatch({ background: ($event.target as HTMLInputElement).value })" />
              <button type="button" @click="stylePatch({ background: '' })">无</button>
            </span>
          </label>
          <label>行高
            <input type="number" min="20" max="200" :value="template.rowHeights[anchor.r]" @change="updateRowHeight(Number(($event.target as HTMLInputElement).value))" />
          </label>
          <label>小数位
            <input type="number" min="0" max="6" :value="valueCell?.style?.decimals ?? ''" @change="setDecimals(($event.target as HTMLInputElement).value)" />
          </label>
          <label>背景图
            <input :value="valueCell?.style?.image ?? ''" placeholder="https:// 或 data:image" @change="setImage(($event.target as HTMLInputElement).value)" />
          </label>
        </div>
        <div v-show="propTab === 'data'">
        <details open>
          <summary>数据绑定</summary>
        <div class="form">
          <label>数据集
            <select :value="valueCell?.binding?.dataset ?? ''" @change="updateBinding({ dataset: ($event.target as HTMLSelectElement).value })">
              <option value="">无</option>
              <option v-for="dataset in datasets" :key="dataset.id" :value="dataset.name">{{ dataset.name }}</option>
            </select>
          </label>
          <label>字段
            <input :value="valueCell?.binding?.field ?? ''" list="field-options" @change="updateBinding({ field: ($event.target as HTMLInputElement).value })" />
            <datalist id="field-options">
              <option v-for="field in fieldOptions" :key="field" :value="field" />
            </datalist>
            <datalist id="dataset-options">
              <option v-for="dataset in datasets" :key="dataset.id" :value="dataset.name" />
            </datalist>
          </label>
          <label>扩展
            <select :value="valueCell?.binding?.expand ?? 'down'" @change="updateBinding({ expand: ($event.target as HTMLSelectElement).value as Binding['expand'] })">
              <option value="down">向下扩展</option>
              <option value="right">向右扩展</option>
              <option value="value">取首行</option>
            </select>
          </label>
          <button type="button" @click="changeTemplate((current) => setBinding(current, dataPos().r, dataPos().c, null))">清除绑定</button>
          <p class="help" v-if="activeDataset">把左侧字段拖到列上。明细字段向下扩展，汇总字段取首行。</p>
        </div>
        </details>
        <details open>
          <summary>分组</summary>
        <div class="form">
          <label>分组字段
            <input :value="template.group?.field ?? ''" list="field-options" placeholder="dept" @change="setGroupField(($event.target as HTMLInputElement).value)" />
          </label>
          <label>下级字段
            <input :value="template.group?.fields?.[1] ?? ''" list="field-options" placeholder="city" @change="setGroupChild(($event.target as HTMLInputElement).value)" />
          </label>
          <div class="inline">
            <label class="check"><input type="checkbox" :checked="template.group?.subtotal !== false" :disabled="!template.group?.field" @change="setGroupFlag('subtotal', ($event.target as HTMLInputElement).checked)" /> 小计</label>
            <label class="check"><input type="checkbox" :checked="template.group?.total !== false" :disabled="!template.group?.field" @change="setGroupFlag('total', ($event.target as HTMLInputElement).checked)" /> 合计</label>
          </div>
          <details>
            <summary>可用公式</summary>
            <p class="help">=ROW()、=SUM()、=AVG()、=MAX()、=MIN()、=COUNT()、=UPPER()、=LOWER()、=TRIM()、=LEN()、=LEFT(staff.name,2)、=RIGHT()、=YEAR()、=MONTH()、=DAY()、=ROUND(staff.salary_money,2)、=IF(staff.age>=18,成年,未成年)。数值列在小计和合计里自动相加。</p>
          </details>
        </div>
        </details>
        <details>
          <summary>条件</summary>
        <div class="form">
          <label>比较
            <select v-model="ruleForm.op">
              <option value="gt">大于</option>
              <option value="gte">大于等于</option>
              <option value="lt">小于</option>
              <option value="lte">小于等于</option>
              <option value="eq">等于</option>
              <option value="ne">不等于</option>
              <option value="contains">包含</option>
            </select>
          </label>
          <label>值<input v-model="ruleForm.value" /></label>
          <button type="button" @click="addRule">添加条件样式</button>
          <p class="help">{{ (valueCell?.rules || []).map((rule) => `${rule.op} ${rule.value}`).join('，') || '当前列还没有条件样式' }}</p>
        </div>
        </details>
        <details>
          <summary>字典</summary>
        <div class="form">
          <label>名称<input v-model="dictForm.name" placeholder="gender" /></label>
          <label>项目<textarea v-model="dictForm.lines" placeholder="1=男&#10;2=女" /></label>
          <button type="button" @click="addDict">添加字典</button>
        </div>
        </details>
        <details>
          <summary>交叉表</summary>
        <div class="form">
          <label>数据集<input v-model="pivotForm.dataset" list="dataset-options" /></label>
          <label>行分组<input v-model="pivotForm.rowField" list="field-options" /></label>
          <label>行下级<input v-model="pivotChild.row" list="field-options" placeholder="可选" /></label>
          <label>列分组<input v-model="pivotForm.colField" list="field-options" /></label>
          <label>列下级<input v-model="pivotChild.col" list="field-options" placeholder="可选" /></label>
          <label>数值字段<input v-model="pivotForm.valueField" list="field-options" /></label>
          <div class="inline">
            <button type="button" @click="applyPivot">放到当前格</button>
            <button type="button" @click="clearPivot">清除</button>
          </div>
          <p v-if="template.pivot" class="help">{{ template.pivot.dataset }}：{{ (template.pivot.rowFields?.length ? template.pivot.rowFields : [template.pivot.rowField]).join(' / ') }} × {{ (template.pivot.colFields?.length ? template.pivot.colFields : [template.pivot.colField]).join(' / ') }}</p>
        </div>
        </details>
        <details>
          <summary>主从</summary>
        <div class="form">
          <label>主数据集<input v-model="linkForm.masterDataset" /></label>
          <label>主字段<input v-model="linkForm.masterField" /></label>
          <label>明细数据集<input v-model="linkForm.detailDataset" /></label>
          <label>明细字段<input v-model="linkForm.detailField" /></label>
          <div class="inline">
            <button type="button" @click="applyLink">设置</button>
            <button type="button" @click="clearLink">清除</button>
          </div>
          <p class="help">主表行紧挨着下一行明细，两行都用向下扩展。Ctrl+C / Ctrl+V 复制和粘贴单元格格式。</p>
        </div>
        </details>
        </div>
        </template>
      </aside>
    </div>
  </div>
</template>
