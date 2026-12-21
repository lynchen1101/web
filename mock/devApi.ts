import type { Plugin } from 'vite'
import {
  adjustPayload,
  balanceAnalysisDataRows,
  balancePayload,
  balanceProjectRows,
  effectivenessPayload,
  periodOptionRows,
  trendPayload,
  volatilityPayload,
} from './mpsData'

interface Category {
  id: number
  name: string
  sortNo: number
  parentId: number | null
}

interface Template {
  rowCount: number
  colCount: number
  colWidths: number[]
  rowHeights: number[]
  merges: { r: number; c: number; rowSpan: number; colSpan: number }[]
  cells: Record<string, { text?: string; binding?: { dataset: string; field: string; expand: string } | null; style?: Record<string, unknown> }>
  params?: { name: string; label: string; type: string; defaultValue?: string; options?: string }[]
  charts?: { title: string; type: string; dataset: string; categoryField: string; valueField: string }[]
  freezeRows?: number
}

interface Report {
  id: number
  name: string
  description: string
  updatedAt: string
  categoryId: number | null
  deletedAt: string | null
  kind: string
  entryPath: string | null
  template: Template
}

interface Datasource {
  id: number
  name: string
  jdbcUrl: string
  username: string
  driverClass: string
  password: string
}

interface Dataset {
  id: number
  name: string
  datasourceId: number | null
  sql: string
  kind: string
  reportId: number | null
}

interface ReasonEdit {
  scopeType: string
  entity: string
  periodDate: string
  targetCode: string
  reason: string | null
  note: string | null
  editedBy: string | null
  editedAt: string | null
}

const SALES_ROWS = [
  { date: '2026-12-01', region: '华东', product: '手持终端 A1', qty: 120, amount: 86000, rate: '92%' },
  { date: '2026-12-03', region: '华南', product: '手持终端 A1', qty: 96, amount: 67200, rate: '88%' },
  { date: '2026-12-05', region: '华北', product: '工业平板 B2', qty: 74, amount: 59200, rate: '81%' },
  { date: '2026-12-08', region: '西南', product: '工业平板 B2', qty: 51, amount: 40800, rate: '76%' },
  { date: '2026-12-11', region: '华东', product: '采集器 C3', qty: 133, amount: 53200, rate: '95%' },
  { date: '2026-12-14', region: '华南', product: '采集器 C3', qty: 88, amount: 35200, rate: '84%' },
]

const SEEDED_DATASETS: Array<{ id: number; name: string; reportId: number | null; sql: string }> = [
  { id: 45, name: 'mps_volatility_analysis', reportId: 4, sql: 'select * from mps_v_volatility_analysis' },
  { id: 46, name: 'mps_balance_analysis', reportId: 4, sql: 'select * from mps_v_balance_analysis' },
  { id: 47, name: 'mps_multi_period_trend', reportId: 4, sql: 'select * from mps_v_multi_period_trend' },
  { id: 48, name: 'mps_plan_adjust_ratio', reportId: 4, sql: 'select * from mps_v_plan_adjust_ratio' },
  { id: 49, name: 'mps_plan_effectiveness', reportId: 4, sql: 'select * from mps_v_plan_effectiveness' },
  { id: 50, name: 'mps_reason_edit', reportId: 4, sql: 'select * from mps_reason_edit' },
  { id: 51, name: 'mps_period_options', reportId: 4, sql: 'select * from mps_v_period_options' },
  { id: 52, name: 'mps_operation_analysis_data', reportId: 4, sql: 'select * from themetis_report.mps_operation_analysis_data' },
  { id: 53, name: 'mps_operation_balance_project', reportId: 4, sql: 'select * from themetis_report.mps_operation_balance_project' },
  { id: 6, name: 'mpo_mrp_accuracy', reportId: null, sql: 'select * from mpo_mrp_accuracy_detail' },
  { id: 7, name: 'mpo_pr_release', reportId: 6, sql: 'select * from mpo_pr_release' },
  { id: 8, name: 'mpo_forecast_release', reportId: null, sql: 'select * from mpo_forecast_release' },
  { id: 9, name: 'mpo_call_release', reportId: null, sql: 'select * from mpo_call_release' },
  { id: 10, name: 'mpo_urgent_qty', reportId: 9, sql: 'select * from mpo_urgent_qty' },
  { id: 11, name: 'mpo_plan_wave_rate', reportId: 7, sql: 'select * from mpo_plan_wave_rate' },
  { id: 12, name: 'mpo_demand_fulfill_rate', reportId: 8, sql: 'select * from mpo_demand_fulfill_rate' },
  { id: 13, name: 'mpo_commit_achieve_rate', reportId: null, sql: 'select * from mpo_commit_achieve_rate' },
  { id: 14, name: 'mpo_manual_rp_stat', reportId: null, sql: 'select * from mpo_manual_rp_stat' },
  { id: 148, name: 'pp_completion_rate', reportId: 10, sql: 'select * from pp_completion_rate' },
  { id: 149, name: 'pp_kitting_ops', reportId: 11, sql: 'select * from pp_kitting_ops' },
  { id: 150, name: 'pp_change_progress', reportId: null, sql: 'select * from pp_change_progress' },
  { id: 151, name: 'pp_wip_monitor', reportId: 12, sql: 'select * from pp_wip_monitor' },
  { id: 152, name: 'pp_unfinished_wo', reportId: null, sql: 'select * from pp_unfinished_wo' },
]

function nowStamp() {
  const date = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function emptyTemplate(): Template {
  return { rowCount: 40, colCount: 16, colWidths: [], rowHeights: [], merges: [], cells: {} }
}

function salesTemplate(): Template {
  const header = { bold: true, align: 'center', background: '#eef3f8' }
  return {
    rowCount: 12,
    colCount: 6,
    colWidths: [140, 120, 160, 100, 120, 100],
    rowHeights: [],
    merges: [{ r: 0, c: 0, rowSpan: 1, colSpan: 6 }],
    freezeRows: 2,
    cells: {
      '0,0': { text: '销售日报', style: { bold: true, fontSize: 16, align: 'center' } },
      '1,0': { text: '日期', style: header },
      '1,1': { text: '区域', style: header },
      '1,2': { text: '产品', style: header },
      '1,3': { text: '数量', style: header },
      '1,4': { text: '金额', style: header },
      '1,5': { text: '达成率', style: header },
      '2,0': { binding: { dataset: '销售明细', field: 'date', expand: 'down' } },
      '2,1': { binding: { dataset: '销售明细', field: 'region', expand: 'down' } },
      '2,2': { binding: { dataset: '销售明细', field: 'product', expand: 'down' } },
      '2,3': { binding: { dataset: '销售明细', field: 'qty', expand: 'down' } },
      '2,4': { binding: { dataset: '销售明细', field: 'amount', expand: 'down' } },
      '2,5': { binding: { dataset: '销售明细', field: 'rate', expand: 'down' } },
    },
    params: [{ name: 'month', label: '月份', type: 'text', defaultValue: '2026-12' }],
    charts: [{ title: '区域金额', type: 'bar', dataset: '销售明细', categoryField: 'region', valueField: 'amount' }],
  }
}

function createState() {
  let categorySeq = 10
  let reportSeq = 20
  let sourceSeq = 2
  let datasetSeq = 200
  const categories: Category[] = [
    { id: 1, name: '主计划报表', sortNo: 1, parentId: null },
    { id: 2, name: '加工计划', sortNo: 2, parentId: null },
    { id: 3, name: '物料计划', sortNo: 3, parentId: null },
    { id: 4, name: '物料计划运营', sortNo: 1, parentId: 3 },
  ]
  const reports: Report[] = [
    sheet(1, '销售日报', '按区域汇总的示例销售明细', 3, '2026-12-16 09:12:00'),
    sheet(2, '库存结存', '仓库结存示例', 3, '2026-12-15 16:40:00'),
    sheet(3, '计划达成明细', '计划与实际对比示例', null, '2026-12-14 11:05:00'),
    board(4, 'MPS 主计划分析', '主计划波动、均衡与有效性', 1, '/mps', '2026-12-16 09:40:00'),
    board(5, '运营一致性报表', '主需求与主计划对比', 1, '/operations/{id}', '2026-12-12 18:22:00'),
    board(6, 'PR直接释放率', '示例看板', 4, '/material?tab=pr.html', '2026-12-11 10:18:00'),
    board(7, '物料计划波动率', '示例看板', 4, '/material?tab=wave.html', '2026-12-10 15:03:00'),
    board(8, '物料需求满足率', '示例看板', 4, '/material?tab=fulfill.html', '2026-12-09 09:47:00'),
    board(9, '急单数量', '示例看板', 4, '/material?tab=urgent.html', '2026-12-08 13:26:00'),
    board(10, '完工率看板', '示例看板', 2, '/process?tab=completion', '2026-12-07 17:55:00'),
    board(11, '齐套运营看板', '示例看板', 2, '/process?tab=kitting', '2026-12-06 08:31:00'),
    board(12, '在制工单执行监控', '示例看板', 2, '/process?tab=wip', '2026-12-05 19:14:00'),
  ]
  const datasources: Datasource[] = [
    {
      id: 1,
      name: '演示库',
      jdbcUrl: 'jdbc:mysql://127.0.0.1:3306/demo?useSSL=false&characterEncoding=UTF-8',
      username: 'demo',
      driverClass: 'com.mysql.cj.jdbc.Driver',
      password: 'demo',
    },
  ]
  const datasets: Dataset[] = [
    { id: 1, name: '销售明细', datasourceId: 1, sql: 'SELECT * FROM sales_daily', kind: 'sql', reportId: 1 },
    { id: 2, name: '库存结存', datasourceId: 1, sql: 'SELECT * FROM inventory', kind: 'sql', reportId: 2 },
    ...SEEDED_DATASETS.map((item) => ({
      id: item.id,
      name: item.name,
      datasourceId: null,
      sql: item.sql,
      kind: 'bean' as const,
      reportId: item.reportId,
    })),
  ]

  const reasonEdits: ReasonEdit[] = []

  function sheet(id: number, name: string, description: string, categoryId: number | null, updatedAt: string): Report {
    return {
      id,
      name,
      description,
      updatedAt,
      categoryId,
      deletedAt: null,
      kind: 'sheet',
      entryPath: null,
      template: id === 1 ? salesTemplate() : emptyTemplate(),
    }
  }

  function board(id: number, name: string, description: string, categoryId: number, entryPath: string, updatedAt: string): Report {
    return {
      id,
      name,
      description,
      updatedAt,
      categoryId,
      deletedAt: null,
      kind: 'board',
      entryPath,
      template: emptyTemplate(),
    }
  }

  function summary(report: Report) {
    return {
      id: report.id,
      name: report.name,
      description: report.description,
      updatedAt: report.updatedAt,
      categoryId: report.categoryId,
      deletedAt: report.deletedAt,
      kind: report.kind,
      entryPath: report.entryPath,
    }
  }

  function datasetView(dataset: Dataset) {
    const source = datasources.find((item) => item.id === dataset.datasourceId)
    return {
      id: dataset.id,
      name: dataset.name,
      datasourceId: dataset.datasourceId,
      datasourceName: source?.name ?? null,
      sql: dataset.sql,
      kind: dataset.kind,
    }
  }

  function opsRows() {
    const weeks = ['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07']
    const people = ['关欣', '刘禹尧', '陈磊']
    const rows: Record<string, unknown>[] = []
    weeks.forEach((week, index) => {
      rows.push({ grain: 'line_point', bucket_key: week, series_key: 'LV2', metric_num: 62 + index * 4, metric_num2: 1200 + index * 80, sort_no: index })
      rows.push({ grain: 'line_point', bucket_key: week, series_key: 'LV3', metric_num: 48 + index * 3, metric_num2: 800, sort_no: index })
      rows.push({ grain: 'trend', bucket_key: week, series_key: 'count_rate', metric_num: 70 + index, metric_num2: 20, sort_no: index })
      rows.push({ grain: 'trend', bucket_key: week, series_key: 'qty_rate', metric_num: 64 + index, metric_num2: 18, sort_no: index })
      people.forEach((name, person) => {
        rows.push({ grain: 'multi_point', bucket_key: week, series_key: name, metric_num: 40 + person * 12 + index, metric_num2: 100, sort_no: index })
      })
    })
    people.forEach((name, person) => {
      rows.push({ grain: 'bar_h_point', series_key: name, metric_num: 55 + person * 10, metric_num2: 300, sort_no: person })
      rows.push({ grain: 'top', series_key: name, metric_num: 80 - person * 8, metric_num2: 40, sort_no: person })
    })
    rows.push({ grain: 'kpi', bucket_key: 'wo_count', metric_num: 86.4, metric_num2: 120, metric_text: '139', sort_no: 1 })
    rows.push({ grain: 'kpi', bucket_key: 'wo_qty', metric_num: 79.2, metric_num2: 980, metric_text: '1238', sort_no: 2 })
    rows.push({ grain: 'kpi', bucket_key: 'total', metric_num: 139, metric_text: '', sort_no: 3 })
    const details = [
      { org: 'A10', project: 'HG2125', vendor: '供应商甲', wo: 'WO-1001', item: 'CP.OS.0001', planner: '关欣', qty: 120, done: 100, supplyOrg: '深圳', day: '11-16', orders: 20, kits: 16 },
      { org: 'A20', project: 'WA151', vendor: '供应商乙', wo: 'WO-1002', item: 'CP.MA.0002', planner: '刘禹尧', qty: 80, done: 60, supplyOrg: '东莞', day: '11-23', orders: 12, kits: 11 },
    ]
    details.forEach((attrs, index) => {
      rows.push({
        grain: 'table_row',
        bucket_key: weeks[0],
        series_key: attrs.planner,
        metric_num: 1,
        metric_text: attrs.planner,
        sort_no: index,
        organization_code: attrs.org,
        attrs,
      })
      rows.push({ grain: 'detail', metric_text: attrs.project, metric_num: 80, metric_num2: 16, sort_no: index, attrs })
      rows.push({ grain: 'heat', series_key: 'factory', metric_text: attrs.supplyOrg, metric_num: 80, metric_num2: attrs.orders, sort_no: index, attrs })
    })
    return {
      columns: ['grain', 'bucket_key', 'series_key', 'metric_num', 'metric_num2', 'metric_text', 'sort_no', 'attrs'],
      rows,
      truncated: false,
    }
  }

  function salesResult() {
    return {
      columns: ['date', 'region', 'product', 'qty', 'amount', 'rate'],
      rows: SALES_ROWS,
      truncated: false,
    }
  }

  function previewOf(report: Report) {
    const template = structuredClone(report.template)
    if (report.id === 5 && report.kind === 'board') {
      const periods = [...Array.from({length:9}, (_,i) => `W${i+1}`), ...Array.from({length:6}, (_,i) => `M${i+1}`)]
      const rows = [
        ['项目号', '计划类型', '需求类型', ...periods],
        ...([
          ['主需求','S&OP',8200], ['主计划','MDS',8500],
          ['物料计划-毛需求','动力电池',6400], ['物料计划-毛需求','储能电池',3200],
          ['物料计划-毛需求','电池合计-毛预测',9600],
          ['物料计划-净需求','动力电池',5600], ['物料计划-净需求','储能电池',2800],
          ['物料计划-净需求','电池合计-净预测',8400],
        ] as const).map(([type, label, value]) => [
          'APS', type, label, ...[1,1.04,1.02,1.08,1.1,1.13,1.14,1.17,1.19,4.1,4.5,4.9,5,5.2,5.3].map(scale => String(Math.round(value * scale))),
        ]),
      ]
      template.rowCount = rows.length + 1
      template.colCount = rows[0].length
      rows.forEach((row, r) => row.forEach((text, c) => { template.cells[`${r+1},${c}`] = { text } }))
    }
    for (const [key, cell] of Object.entries(template.cells)) {
      if (!cell.binding || cell.binding.expand !== 'down') continue
      const [row, col] = key.split(',').map(Number)
      SALES_ROWS.forEach((record, index) => {
        const value = record[cell.binding!.field as keyof typeof record]
        template.cells[`${row + index},${col}`] = { text: value == null ? '' : String(value), style: cell.style }
      })
    }
    const amountByRegion = new Map<string, number>()
    for (const row of SALES_ROWS) amountByRegion.set(row.region, (amountByRegion.get(row.region) ?? 0) + row.amount)
    return {
      template,
      charts: (template.charts ?? []).map((chart) => ({
        title: chart.title,
        type: chart.type,
        dataset: chart.dataset,
        categories: [...amountByRegion.keys()],
        values: [...amountByRegion.values()],
      })),
    }
  }

  function runDataset(dataset: Dataset, query: URLSearchParams, body: Record<string, string | null> | null) {
    const entity = query.get('entity') || body?.entity || 'cp'
    const period = query.get('period') || '2026-12-07'
    if (dataset.name === 'mps_period_options') {
      return { columns: ['scope', 'periodDate', 'periodLabel'], rows: periodOptionRows(), truncated: false }
    }
    if (dataset.name === 'mps_volatility_analysis') {
      return { columns: ['id'], rows: [volatilityPayload(entity, period)], truncated: false }
    }
    if (dataset.name === 'mps_balance_analysis') {
      return { columns: ['id'], rows: [balancePayload(entity, period)], truncated: false }
    }
    if (dataset.name === 'mps_operation_analysis_data') {
      return { columns: ['analysis_object_code', 'indicator_item_code'], rows: balanceAnalysisDataRows(), truncated: false }
    }
    if (dataset.name === 'mps_operation_balance_project') {
      return { columns: ['project_code'], rows: balanceProjectRows(), truncated: false }
    }
    if (dataset.name === 'mps_multi_period_trend') {
      return { columns: ['id'], rows: [trendPayload(entity, query.get('start') || PERIOD_START, query.get('end') || PERIOD_END)], truncated: false }
    }
    if (dataset.name === 'mps_plan_adjust_ratio') {
      return { columns: ['id'], rows: [adjustPayload(entity, period)], truncated: false }
    }
    if (dataset.name === 'mps_plan_effectiveness') {
      return { columns: ['id'], rows: [effectivenessPayload(entity, period)], truncated: false }
    }
    if (dataset.name === 'mps_reason_edit') {
      return runReasonEdit(query, body)
    }
    if (dataset.name.startsWith('mpo_') || dataset.name.startsWith('pp_')) {
      return opsRows()
    }
    if (dataset.name.includes('销售') || dataset.sql.toLowerCase().includes('sales')) return salesResult()
    return {
      columns: ['name', 'value'],
      rows: [
        { name: '示例A', value: 120 },
        { name: '示例B', value: 86 },
        { name: '示例C', value: 54 },
      ],
      truncated: false,
    }
  }

  function runReasonEdit(query: URLSearchParams, body: Record<string, string | null> | null) {
    const action = body?.action
    if (action === 'save' && body) {
      const found = reasonEdits.find((item) => sameReason(item, body))
      const next: ReasonEdit = {
        scopeType: body.scopeType || '',
        entity: body.entity || '',
        periodDate: body.periodDate || '',
        targetCode: body.targetCode || '',
        reason: body.reason,
        note: body.note,
        editedBy: body.editedBy || 'mock',
        editedAt: nowStamp(),
      }
      if (found) Object.assign(found, next)
      else reasonEdits.push(next)
      return { columns: ['ok'], rows: [{ ok: true }], truncated: false }
    }
    if (action === 'delete' && body) {
      const index = reasonEdits.findIndex((item) => sameReason(item, body))
      if (index >= 0) reasonEdits.splice(index, 1)
      return { columns: ['ok'], rows: [{ ok: true }], truncated: false }
    }
    const rows = reasonEdits.filter((item) => {
      if (query.get('entity') && item.entity !== query.get('entity')) return false
      if (query.get('period') && item.periodDate !== query.get('period')) return false
      if (query.get('scopeType') && item.scopeType !== query.get('scopeType')) return false
      return true
    })
    return { columns: ['scopeType', 'targetCode', 'reason', 'note'], rows, truncated: false }
  }

  return {
    listCategories: () => categories.map((item) => ({ ...item })),
    createCategory(name: string, parentId: number | null) {
      const category = { id: ++categorySeq, name, sortNo: categories.length + 1, parentId }
      categories.push(category)
      return { ...category }
    },
    renameCategory(id: number, name: string) {
      const category = categories.find((item) => item.id === id)
      if (!category) return null
      category.name = name
      return { ...category }
    },
    deleteCategory(id: number) {
      const category = categories.find((item) => item.id === id)
      if (!category) return false
      for (const child of categories) {
        if (child.parentId === id) child.parentId = category.parentId
      }
      for (const report of reports) {
        if (report.categoryId === id) report.categoryId = null
      }
      const index = categories.findIndex((item) => item.id === id)
      categories.splice(index, 1)
      return true
    },
    listReports: () => reports.filter((item) => !item.deletedAt).map(summary),
    listRecycle: () => reports.filter((item) => item.deletedAt).map(summary),
    getReport(id: number) {
      const report = reports.find((item) => item.id === id && !item.deletedAt)
      return report ? { ...summary(report), template: structuredClone(report.template) } : null
    },
    createReport(input: { name?: string; description?: string; categoryId?: number | null; kind?: string; entryPath?: string | null }) {
      const report: Report = {
        id: ++reportSeq,
        name: input.name || '未命名报表',
        description: input.description || '',
        updatedAt: nowStamp(),
        categoryId: input.categoryId ?? null,
        deletedAt: null,
        kind: input.kind === 'board' ? 'board' : 'sheet',
        entryPath: input.entryPath || null,
        template: emptyTemplate(),
      }
      reports.unshift(report)
      return { ...summary(report), template: structuredClone(report.template) }
    },
    updateReport(id: number, input: { name?: string; description?: string | null; template?: Template | null; kind?: string | null; entryPath?: string | null }) {
      const report = reports.find((item) => item.id === id)
      if (!report) return null
      if (input.name != null) report.name = input.name
      if (input.description != null) report.description = input.description
      if (input.kind) report.kind = input.kind
      if (input.entryPath !== undefined) report.entryPath = input.entryPath
      if (input.template) report.template = input.template
      report.updatedAt = nowStamp()
      return { ...summary(report), template: structuredClone(report.template) }
    },
    deleteReport(id: number) {
      const report = reports.find((item) => item.id === id)
      if (report) report.deletedAt = nowStamp()
    },
    restoreReport(id: number) {
      const report = reports.find((item) => item.id === id)
      if (report) report.deletedAt = null
    },
    purgeReport(id: number) {
      const index = reports.findIndex((item) => item.id === id)
      if (index >= 0) reports.splice(index, 1)
    },
    moveReports(ids: number[], categoryId: number | null) {
      for (const report of reports) {
        if (ids.includes(report.id)) report.categoryId = categoryId
      }
      return { message: '已移动' }
    },
    previewReport(id: number) {
      const report = reports.find((item) => item.id === id)
      return report ? previewOf(report) : null
    },
    listDatasources: () => datasources.map(({ password: _password, ...item }) => item),
    createDatasource(input: Partial<Datasource>) {
      const source: Datasource = {
        id: ++sourceSeq,
        name: input.name || '未命名数据源',
        jdbcUrl: input.jdbcUrl || '',
        username: input.username || '',
        driverClass: input.driverClass || 'com.mysql.cj.jdbc.Driver',
        password: input.password || '',
      }
      datasources.push(source)
      return { id: source.id, name: source.name, jdbcUrl: source.jdbcUrl, username: source.username, driverClass: source.driverClass }
    },
    updateDatasource(id: number, input: Partial<Datasource>) {
      const source = datasources.find((item) => item.id === id)
      if (!source) return null
      if (input.name != null) source.name = input.name
      if (input.jdbcUrl != null) source.jdbcUrl = input.jdbcUrl
      if (input.username != null) source.username = input.username
      if (input.driverClass != null) source.driverClass = input.driverClass
      if (input.password) source.password = input.password
      return { id: source.id, name: source.name, jdbcUrl: source.jdbcUrl, username: source.username, driverClass: source.driverClass }
    },
    deleteDatasource(id: number) {
      const index = datasources.findIndex((item) => item.id === id)
      if (index >= 0) datasources.splice(index, 1)
    },
    listTables: () => ['sales_daily', 'inventory', 'mps_material'],
    listColumns: (table: string) => {
      if (table === 'inventory') return ['sku', 'warehouse', 'qty', 'amount']
      if (table === 'mps_material') return ['code', 'name', 'project', 'qty']
      return ['date', 'region', 'product', 'qty', 'amount', 'rate']
    },
    listDatasets: () => datasets.map(datasetView),
    listReportDatasets: (reportId: number) => datasets.filter((item) => item.reportId === reportId).map(datasetView),
    createDataset(input: { name?: string; datasourceId?: number | null; sql?: string; kind?: string; reportId?: number }) {
      const dataset: Dataset = {
        id: ++datasetSeq,
        name: input.name || '未命名数据集',
        datasourceId: input.datasourceId ?? null,
        sql: input.sql || '',
        kind: input.kind || 'sql',
        reportId: input.reportId ?? null,
      }
      datasets.push(dataset)
      return datasetView(dataset)
    },
    updateDataset(id: number, input: { name?: string; datasourceId?: number | null; sql?: string; kind?: string }) {
      const dataset = datasets.find((item) => item.id === id)
      if (!dataset) return null
      if (input.name != null) dataset.name = input.name
      if (input.datasourceId !== undefined) dataset.datasourceId = input.datasourceId
      if (input.sql != null) dataset.sql = input.sql
      if (input.kind) dataset.kind = input.kind
      return datasetView(dataset)
    },
    deleteDataset(id: number) {
      const index = datasets.findIndex((item) => item.id === id)
      if (index >= 0) datasets.splice(index, 1)
    },
    detachDataset(reportId: number, datasetId: number) {
      const dataset = datasets.find((item) => item.id === datasetId && item.reportId === reportId)
      if (!dataset) return
      const shared = datasets.some((item) => item.id !== datasetId && item.name === dataset.name && item.reportId != null)
      if (shared) dataset.reportId = null
      else {
        const index = datasets.findIndex((item) => item.id === datasetId)
        datasets.splice(index, 1)
      }
    },
    copyReportDatasets(reportId: number, fromId: number) {
      const copies = datasets.filter((item) => item.reportId === fromId).map((item) => ({
        ...item,
        id: ++datasetSeq,
        reportId,
      }))
      datasets.push(...copies)
    },
    runDataset,
  }
}

const PERIOD_START = '2026-11-02'
const PERIOD_END = '2026-12-07'

function sameReason(item: ReasonEdit, body: Record<string, string | null>) {
  return item.scopeType === body.scopeType
    && item.entity === body.entity
    && item.periodDate === body.periodDate
    && item.targetCode === body.targetCode
}

function matchPath(path: string, pattern: string) {
  const names: string[] = []
  const source = pattern.replace(/:([A-Za-z]+)/g, (_match, name: string) => {
    names.push(name)
    return '([^/]+)'
  })
  const found = path.match(new RegExp(`^${source}$`))
  if (!found) return null
  const params: Record<string, string> = {}
  names.forEach((name, index) => {
    params[name] = decodeURIComponent(found[index + 1])
  })
  return params
}

function readBody(req: { on: (event: string, listener: (chunk?: Buffer) => void) => void }): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk?: Buffer) => {
      if (chunk) chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', () => reject(new Error('读取请求失败')))
  })
}

function readCookie(header: string | undefined, name: string) {
  const item = (header || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))
  if (!item) return ''
  try {
    return decodeURIComponent(item.slice(name.length + 1))
  } catch {
    return ''
  }
}

function sendJson(res: { statusCode: number; setHeader: (name: string, value: string) => void; end: (body?: string) => void }, status: number, body?: unknown) {
  res.statusCode = status
  if (status === 204) {
    res.end()
    return true
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body ?? null))
  return true
}

export function mockApiPlugin(): Plugin {
  const state = createState()
  return {
    name: 'mock-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url || '/', 'http://127.0.0.1')
        if (!url.pathname.startsWith('/api')) {
          next()
          return
        }
        const path = url.pathname.replace(/\/$/, '') || '/'
        const method = (req.method || 'GET').toUpperCase()
        try {
          res.setHeader('Cache-Control', 'no-store')
          const text = method === 'GET' || method === 'DELETE' ? '' : await readBody(req)
          const body = text ? JSON.parse(text) as Record<string, unknown> : {}
          const sessionUser = readCookie(req.headers.cookie, 'rs_user')
          const handled = handle(state, method, path, url, body, res, sessionUser)
          if (!handled) sendJson(res, 404, { message: `mock 未实现：${method} ${path}` })
        } catch (error) {
          const message = error instanceof Error ? error.message : 'mock 处理失败'
          sendJson(res, 400, { message })
        }
      })
    },
  }
}

/** 与 seed-mrp-pr-release-rate / jit 灌数一致：组织编码为 `1`、`2`，非 CN01 */
const MPO_ORG_CODES = ['1', '2']

/** 与 scripts/seed-mrp-jit-ok-rate.mjs 一致 */
const MRP_JIT_PERIODS = [
  { code: 'w-20261207', start: '2026-12-07', days: 62 },
  { code: 'w-20260114', start: '2026-01-14', days: 48 },
  { code: 'w-20260211', start: '2026-02-11', days: 52 },
] as const

function addDaysYmd(ymd: string, days: number) {
  const d = new Date(`${ymd}T12:00:00`)
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

function mrpJitOkPeriodAuxRows() {
  return MRP_JIT_PERIODS.map((p) => ({
    planning_period_code: p.code,
    start_date: p.start,
    end_date: addDaysYmd(p.start, p.days - 1),
  }))
}

function mrpJitOkMockRows() {
  const lv1 = ['一级料（电脑）', 'PCB', '镜头模组', '结构件'] as const
  const targetRate: Record<string, number> = {
    '一级料（电脑）': 0.2318,
    PCB: 0.8392,
    镜头模组: 2.1683,
    结构件: 6.937,
  }
  const rows: Record<string, unknown>[] = []
  MRP_JIT_PERIODS.forEach((period) => {
    MPO_ORG_CODES.forEach((organization_code, oi) => {
      ;(['DUN-WEEK', 'DUN-DAY', 'DUN-TIME'] as const).forEach((figure_code, fi) => {
        lv1.forEach((material_category_lv1, ci) => {
          const rateScale = oi === 0 ? 1 : 0.9
          for (let day = 0; day < period.days; day += 4) {
            const ymd = addDaysYmd(period.start, day)
            const bucket_from_date =
              figure_code === 'DUN-TIME' ? `${ymd} ${String(8 + (day % 3) * 4).padStart(2, '0')}:00:00` : ymd
            const plan = 100
            const wave = 0.88 + 0.12 * Math.sin(day / 5 + ci + fi + period.start.length)
            const actual = Math.max(
              1,
              Math.round(plan * (targetRate[material_category_lv1] ?? 1) * rateScale * wave),
            )
            const base = {
              planning_period_code: period.code,
              organization_code,
              material_category_lv1,
              material_category_lv2: material_category_lv1,
              bucket_from_date,
              figure_code,
            }
            rows.push({ ...base, bucket_qty: actual, source_code: figure_code })
            rows.push({ ...base, bucket_qty: plan, source_code: 'MRP_PLAN' })
          }
        })
      })
    })
  })
  return rows
}

function dunWeekFromYmd(ymd: string) {
  return `DUN-W${ymd.replace(/-/g, '')}`
}

function weekPeriodFromYmd(ymd: string) {
  return `W-${ymd.replace(/-/g, '')}`
}

/** 波动率 / 满足率：期次编码须以 8 位日期结尾 */
function mpoPlanPeriodBatch() {
  return [
    { code: dunWeekFromYmd('2026-10-06'), start: '2026-10-06' },
    { code: dunWeekFromYmd('2026-10-13'), start: '2026-10-13' },
    { code: dunWeekFromYmd('2026-11-04'), start: '2026-11-04' },
    { code: dunWeekFromYmd('2026-11-11'), start: '2026-11-11' },
    { code: dunWeekFromYmd('2026-11-18'), start: '2026-11-18' },
    { code: dunWeekFromYmd('2026-12-02'), start: '2026-12-02' },
    { code: dunWeekFromYmd('2026-12-09'), start: '2026-12-09' },
  ]
}

function mpoWaveMockRows(trend: number[]) {
  const materials = ['YC-MAT-001', 'YC-MAT-002', 'YC-MAT-003']
  const rows: Record<string, unknown>[] = []
  mpoPlanPeriodBatch().forEach((p, pi) => {
    const v = trend[pi % trend.length]
    const winStart =
      p.start >= '2026-11-30' ? '2026-11-30' : p.start >= '2026-11-02' ? '2026-11-02' : '2026-09-28'
    materials.forEach((material, j) => {
      rows.push(
        {
          planning_period_code: p.code,
          organization_code: MPO_ORG_CODES[j % MPO_ORG_CODES.length],
          material,
          material_category_lv1: '结构件',
          material_category_lv2: 'L2',
          material_category_lv3: 'L3',
          week_start: winStart,
          bucket_qty: 3200 + v * 20 + j * 250,
          source_code: 'RECEIVE',
          planner_code: 'plan.a',
        },
        {
          planning_period_code: p.code,
          organization_code: MPO_ORG_CODES[j % MPO_ORG_CODES.length],
          material,
          material_category_lv1: '结构件',
          material_category_lv2: 'L2',
          material_category_lv3: 'L3',
          week_start: p.start,
          bucket_qty: 2900 + v * 18 + j * 200,
          source_code: 'MRP_ADJ',
          planner_code: 'plan.a',
        },
      )
    })
  })
  return rows
}

function mpoFulfillMockRows(trend: number[]) {
  const materials = ['YC-FUL-001', 'YC-FUL-002']
  const rows: Record<string, unknown>[] = []
  mpoPlanPeriodBatch().forEach((p, pi) => {
    const v = trend[pi % trend.length]
    const winStart =
      p.start >= '2026-11-30' ? '2026-11-30' : p.start >= '2026-11-02' ? '2026-11-02' : '2026-09-28'
    materials.forEach((material, j) => {
      const qtyBase = 3200 + v * 25 + j * 400
      rows.push(
        {
          planning_period_code: p.code,
          organization_code: MPO_ORG_CODES[j % MPO_ORG_CODES.length],
          material,
          material_category_lv1: '结构件',
          material_category_lv2: 'L2',
          material_category_lv3: ['结构件', '镜头模组', 'PCB', '一级料（电脑）'][j % 4],
          week_start: winStart,
          org_bucket_qty: qtyBase,
          source_code: 'RECEIVE',
        },
        {
          planning_period_code: p.code,
          organization_code: MPO_ORG_CODES[j % MPO_ORG_CODES.length],
          material,
          material_category_lv1: '结构件',
          material_category_lv2: 'L2',
          material_category_lv3: ['结构件', '镜头模组', 'PCB', '一级料（电脑）'][j % 4],
          week_start: p.start,
          org_bucket_qty: qtyBase - 200,
          source_code: 'MRP_ADJ',
        },
        {
          planning_period_code: p.code,
          organization_code: MPO_ORG_CODES[j % MPO_ORG_CODES.length],
          material,
          material_category_lv1: '结构件',
          material_category_lv2: 'L2',
          material_category_lv3: ['结构件', '镜头模组', 'PCB', '一级料（电脑）'][j % 4],
          week_start: p.start,
          org_bucket_qty: 1800 + v * 10,
          source_code: 'RECEIVE',
        },
      )
    })
  })
  return rows
}

/** 物料计划辅助数据集（组织列表、期次元数据等） */
function mpoAuxRows(id: number): Record<string, unknown>[] | null {
  if (id === 195) return mrpJitOkPeriodAuxRows()
  if ([196, 204, 239, 249].includes(id)) {
    return MPO_ORG_CODES.map((organization_code) => ({ organization_code }))
  }
  return null
}

// 看板的数据集编号由各模块的 data-config.js 指定，仅供本地演示。
function boardRows(id: number) {
  const trend = [86, 90, 88, 91, 93, 92, 95, 96]
  const kpis = (values: Record<string, number>) => Object.entries(values).map(([bucket_key, metric_num]) =>
    ({ grain: 'kpi', bucket_key, metric_num }))
  const factories = ['一厂','二厂','三厂']
  const dimension = (i: number) => ({
    factory:factories[i%3], project:`项目 ${i%4+1}`, planner:`计划员 ${i%5+1}`,
  })
  if (id === 148) return [
    { grain:'kpi', bucket_key:'wo_count', metric_num:96, metric_num2:960, metric_text:'1,000' },
    { grain:'kpi', bucket_key:'wo_qty', metric_num:94, metric_num2:9400, metric_text:'10,000' },
    ...kpis({ total:1000 }),
    ...trend.flatMap((v,i) => ['count_rate','qty_rate'].map((series_key,j) => ({
      grain:'trend', bucket_key:`W${41+i}`, series_key, metric_num:v-j*2,
    }))),
    ...Array.from({length:1000}, (_,i) => {
      const closed = i % 25 !== 0
      const qty = closed ? (i % 25 <= 5 ? 9 : 10) : 15
      const date = `2026-12-${String(1+i%14).padStart(2,'0')}`
      return { grain:'table_row', attrs:{ ...dimension(i), supplyOrg:factories[i%3], org:`CN0${i%3+1}`,
        vendor:`供应商 ${i%6+1}`, wo:`WO${10001+i}`, item:`M${300+i%12}`, qty, done:closed ? qty : 0,
        status:closed ? '已完工' : '进行中', planEnd:date, finish:closed ? date : '—' } }
    }),
  ]
  if (id === 149) return [
    ...kpis({ total:1000, kit_qty:962, kit_rate:96.2, overdue:18, done:938 }),
    ...['齐套','不齐套'].map((bucket_key,i) => ({grain:'donut', series_key:'齐套 / 不齐套', bucket_key, metric_num:[96.2,3.8][i]})),
    ...trend.flatMap((v,i) => ['工单量','缺料量','齐套率'].map((series_key,j) => ({
      grain:'history', series_key, bucket_key:`W${41+i}`, metric_num:[100,100-v,v][j],
    }))),
    ...Array.from({length:10},(_,i) => {
      const kits = i < 2 ? 97 : 96
      return { grain:'detail', attrs:{ ...dimension(i), woType:'标准', clazz:'成品', done:'全部', feed:'已投料',
        overdue:'全部', orders:100, kits, rate:kits } }
    }),
    { grain:'detail_total', metric_num:96.2, metric_num2:1000, metric_text:'962', attrs:{groups:10} },
    ...factories.flatMap((metric_text,i) => trend.map((v,j) => ({
      grain:'heat', series_key:'factory', metric_text, attrs:{day:`12-${10+j}`, orders:100, kits:v-i},
    }))),
  ]
  if (id === 150) return [
    ...['计划好','执行好'].flatMap((series_key,i) => [
      { grain:'meter', series_key, bucket_key:i ? '工单完工率' : '计划准确率', metric_text:'核心指标', metric_num:96, metric_num2:95, attrs:{ok:true} },
      { grain:'meter', series_key, bucket_key:i ? '交付达成率' : '计划稳定率', metric_text:'核心指标', metric_num:91, metric_num2:95, attrs:{ok:false} },
    ]),
    { grain:'card', series_key:'执行好', bucket_key:'过期工单', metric_text:'18 份' },
  ]
  if (id === 151) return [
    ...kpis({ open_days:12, fg_qty:8510, start_overdue:13, done_overdue:8 }),
    ...factories.map((factory,i) => ({grain:'matrix',attrs:{...dimension(i), factory, metric:'工单数', total:[300,320,380][i],
      s1:[4,6,3][i], s2:0, s3:0, s3p:0, sUnlisted:0, f0:[12,16,12][i], f1:[2,4,2][i], f2:0, f3:0, f3p:0, fUnlisted:0 }})),
    ...factories.flatMap((bucket_key,i) => ['开工执行','完工执行'].map((series_key,j) =>
      ({ grain:'overdue_bar', series_key, bucket_key, metric_num:[[4,6,3],[2,4,2]][j][i] }))),
  ]
  if (id === 152) return [
    ...kpis({ open:40, overdue:18, overdue_unfed:6, week_open:12, factories:3 }),
    ...factories.flatMap((bucket_key,i) => ['过期部分完工','过期未完工'].map((series_key,j) => ({
      grain:'stack', series_key, bucket_key, metric_num:[[2,3,1],[4,5,3]][j][i],
    }))),
    ...['1 天','2 天','3 天','超过 3 天'].map((bucket_key,i) => ({ grain:'bucket_bar', bucket_key, metric_num:[9,4,3,2][i] })),
    ...factories.map((factory,i) => ({grain:'matrix',attrs:{ ...dimension(i),factory,open:[13,16,11][i],overdueTotal:[6,8,4][i],
      odPartial:[2,3,1][i],odFed:[2,3,1][i],odUnfed:2,w0Partial:1,w0Fed:2,w0Unfed:1,w1Partial:1,w1Fed:1,w1Unfed:0,w2Partial:0,w2Fed:[1,2,1][i],w2Unfed:0 }})),
  ]
  if (id === 10) return trend.flatMap((v,i) => {
    const bucket_key = `2026-${String(i+4).padStart(2,'0')}`
    const metric_num = (100-v)*400
    return [{ grain:'month_stat', bucket_key, metric_num, metric_num2:1 },
      { grain:'table_row', bucket_key, metric_num, metric_text:'计划员 A' }]
  })
  if (id === 12) return mpoFulfillMockRows(trend)
  if (id === 14) {
    return Array.from({ length: 24 }, (_, i) => ({
      invoice_id: `MR${1000 + i}`,
      status: '开放',
      organization_code: MPO_ORG_CODES[i % MPO_ORG_CODES.length],
      material: `MAT-${300 + i}`,
      suggested_planned_quantity: 8 + (i % 12),
      ctp_request_date: `2026-${String((i % 3) + 10).padStart(2, '0')}-${String((i % 20) + 1).padStart(2, '0')}`,
    }))
  }
  if (id === 6) return mrpJitOkMockRows()
  if (id === 13) {
    const rows: Record<string, unknown>[] = []
    const period = dunWeekFromYmd('2026-12-01')
    trend.forEach((v, i) => {
      const bucket_from_date = `2026-11-${String(10 + i).padStart(2, '0')}`
      const lv1 = ['结构件', '镜头模组', 'PCB', '一级料（电脑）'][i % 4]
      ;(
        [
          ['RECEIVE', 62 + v],
          ['SYS_FIG_SUPPLIER_COMMIT_QTY', 78 + v],
          ['SYS_FIG_MATERIAL_CALL_QTY', 72 + v],
        ] as const
      ).forEach(([source_code, bucket_qty]) => {
        rows.push({
          planning_period_code: period,
          organization_code: MPO_ORG_CODES[i % MPO_ORG_CODES.length],
          material: `YC-CMT-${100 + i}`,
          material_category_lv1: lv1,
          material_category_lv2: `${lv1}-L2`,
          material_category_lv3: lv1,
          bucket_from_date,
          bucket_qty,
          figure_code: 'DUN-WEEK',
          source_code,
        })
      })
    })
    return rows
  }
  if (id === 7) {
    const weeks = ['2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14']
    return weeks.flatMap((ymd, i) => {
      const v = trend[i % trend.length]
      const planning_period_code = weekPeriodFromYmd(ymd)
      return MPO_ORG_CODES.flatMap((organization_code, j) => [
        {
          planning_period_code,
          organization_code,
          planner_code: `demo.planner${String((j + 1) * 6 + (i % 3)).padStart(2, '0')}`,
          total_pr_cnt: 160 + i * 4 + j * 12,
          release_pr_cnt: 90 + v - j * 3,
        },
      ])
    })
  }
  if (id === 8) {
    return MPO_ORG_CODES.flatMap((organization_code, oi) =>
      trend.flatMap((v, i) => {
        const period_code = `W-202612${String(10 + i).padStart(2, '0')}`
        const scale = 1 - oi * 0.08
        const total_cnt = Math.round((16500 + i * 20) * scale)
        const direct_cnt = Math.round(total_cnt * (v / 100))
        return [
          {
            grain: 'lv1',
            period_code,
            organization_code,
            dim_key: 'all',
            dim_label: '全部',
            total_cnt,
            direct_cnt,
          },
          ...['结构件', '镜头模组', 'PCB'].map((dim, j) => ({
            grain: 'lv2',
            period_code,
            organization_code,
            dim_key: dim,
            dim_label: dim,
            total_cnt: Math.round(total_cnt / 3),
            direct_cnt: Math.max(0, Math.round(direct_cnt / 3) - j * 15),
          })),
          ...['1·结构件', '2·镜头模组', '3·PCB'].map((dim, j) => ({
            grain: 'lv3',
            period_code,
            organization_code,
            dim_key: dim,
            dim_label: dim,
            total_cnt: Math.round(total_cnt / 4),
            direct_cnt: Math.max(0, Math.round(direct_cnt / 4) - j * 20),
          })),
        ]
      }),
    )
  }
  if (id === 9) {
    const rows: Record<string, unknown>[] = []
    trend.forEach((v, i) => {
      const weekYmd = `2026-11-${String(4 + i * 7).padStart(2, '0')}`
      const dayYmd = `2026-12-${String(1 + i).padStart(2, '0')}`
      ;(['DUN-WEEK', 'DUN-DAY'] as const).forEach((figure_code) => {
        const isWeek = figure_code === 'DUN-WEEK'
        rows.push({
          figure_code,
          jit_period_code: isWeek ? dunWeekFromYmd(weekYmd) : dunWeekFromYmd(dayYmd),
          organization_code: MPO_ORG_CODES[i % MPO_ORG_CODES.length],
          equal_mrp_total: (isWeek ? 60 : 42) + v + i * 2,
          no_equal_mrp_total: Math.max(8, (isWeek ? 36 : 52) - Math.floor(v / 8)),
        })
      })
    })
    return rows
  }
  if (id === 11) return mpoWaveMockRows(trend)
  return []
}

/** 预测 mock：全部组织时合并各组织的 lv1 期次汇总，避免前端重复计数 */
function aggregateForecastMockLv1(rows: Record<string, unknown>[]) {
  const lv1ByPeriod = new Map<string, Record<string, unknown>>()
  const rest: Record<string, unknown>[] = []
  rows.forEach((r) => {
    if (r.grain === 'lv1') {
      const period = String(r.period_code || '')
      const cur = lv1ByPeriod.get(period)
      if (!cur) {
        lv1ByPeriod.set(period, { ...r, organization_code: '' })
        return
      }
      cur.total_cnt = (Number(cur.total_cnt) || 0) + (Number(r.total_cnt) || 0)
      cur.direct_cnt = (Number(cur.direct_cnt) || 0) + (Number(r.direct_cnt) || 0)
      return
    }
    rest.push(r)
  })
  if (!lv1ByPeriod.size) return rows
  const firstOrg = String(rows[0]?.organization_code || MPO_ORG_CODES[0] || '')
  const lv2lv3 = rest.filter((r) => String(r.organization_code || '') === firstOrg)
  return [...lv1ByPeriod.values(), ...lv2lv3]
}

function periodCodeToYmd(code: string): string | null {
  const m = String(code || '').match(/(\d{8})$/)
  if (!m) return null
  const s = m[1]
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`
}

/** 本地 mock：按 run body 过滤，使查询/组织/维度切换有可见变化 */
function applyMpoRunBodyFilter(id: number, rows: Record<string, unknown>[], body: Record<string, string> | null) {
  if (!body || !rows.length) return rows
  const start = body.start_date || ''
  const end = body.end_date || ''
  const org = body.organization_code || ''
  const figure = body.figure_code || ''
  const period = body.planning_period_code || ''

  const filtered = rows.filter((r) => {
    if (org) {
      const rowOrg = String(r.organization_code ?? '').trim()
      if (rowOrg !== org) return false
    }
    if (figure && String(r.figure_code || '').trim() && String(r.figure_code) !== figure) return false
    if (period && String(r.planning_period_code || '').trim()) {
      const rp = String(r.planning_period_code).trim().toLowerCase()
      const bp = period.trim().toLowerCase()
      if (rp !== bp) return false
    }

    const day = String(r.bucket_from_date || r.week_start || r.ctp_request_date || '').slice(0, 10)
    if (start && day && day < start) return false
    if (end && day && day > end) return false

    if (id === 7 && (start || end)) {
      const ps = periodCodeToYmd(String(r.planning_period_code || ''))
      if (ps) {
        if (start && ps < start) return false
        if (end && ps > end) return false
      }
    }

    if (id === 9 && (start || end)) {
      const ps = periodCodeToYmd(String(r.jit_period_code || ''))
      if (ps) {
        if (start && ps < start) return false
        if (end && ps > end) return false
      }
    }

    if (id === 8 && (start || end)) {
      const ps = periodCodeToYmd(String(r.period_code || '').replace(/^W-/, 'DUN-W'))
      if (!ps) {
        const m = String(r.period_code || '').match(/(\d{8})/)
        if (m) {
          const s = m[1]
          const d = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`
          if (start && d < start) return false
          if (end && d > end) return false
        }
      } else {
        if (start && ps < start) return false
        if (end && ps > end) return false
      }
    }

    return true
  })

  if (id === 8 && !org) return aggregateForecastMockLv1(filtered)
  return filtered
}

function handle(
  state: ReturnType<typeof createState>,
  method: string,
  path: string,
  url: URL,
  body: Record<string, unknown>,
  res: { statusCode: number; setHeader: (name: string, value: string) => void; end: (body?: string) => void },
  sessionUser = '',
) {
  if (path === '/api/auth/me' && method === 'GET') {
    if (!sessionUser) return sendJson(res, 401, { message: '未登录' })
    return sendJson(res, 200, { username: sessionUser, displayName: sessionUser })
  }
  if (path === '/api/auth/login' && method === 'POST') {
    const username = String(body.username || '').trim()
    const password = String(body.password || '')
    if (!username || !password) return sendJson(res, 400, { message: '请输入用户名和密码' })
    res.setHeader('Set-Cookie', `rs_user=${encodeURIComponent(username)}; Path=/; SameSite=Lax`)
    return sendJson(res, 200, { username, displayName: username })
  }
  if (path === '/api/auth/logout' && method === 'POST') {
    res.setHeader('Set-Cookie', 'rs_user=; Path=/; Max-Age=0; SameSite=Lax')
    return sendJson(res, 204)
  }

  if (path === '/api/codes' && method === 'GET') {
    const text = url.searchParams.get('text') || 'MOCK'
    res.statusCode = 200
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8')
    res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="160" height="42"><rect width="160" height="42" fill="#111827"/><text x="8" y="26" fill="#ffffff" font-size="12" font-family="sans-serif">${text.replace(/[<>&]/g, '')}</text></svg>`)
    return true
  }

  const exportMatch = matchPath(path, '/api/reports/:id/export') || matchPath(path, '/api/reports/:id/pdf')
  if (exportMatch && method === 'POST') {
    const report = state.getReport(Number(exportMatch.id))
    const filename = encodeURIComponent(`${report?.name || 'report'}.csv`)
    res.statusCode = 200
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${filename}`)
    res.end('\uFEFF日期,区域,产品,数量,金额\n2026-12-01,华东,手持终端 A1,120,86000\n')
    return true
  }

  if (path === '/api/reports/categories' && method === 'GET') return sendJson(res, 200, state.listCategories())
  if (path === '/api/reports/categories' && method === 'POST') {
    return sendJson(res, 200, state.createCategory(String(body.name || ''), (body.parentId as number | null) ?? null))
  }
  const category = matchPath(path, '/api/reports/categories/:id')
  if (category && method === 'PUT') {
    const saved = state.renameCategory(Number(category.id), String(body.name || ''))
    return saved ? sendJson(res, 200, saved) : sendJson(res, 404, { message: '文件夹不存在' })
  }
  if (category && method === 'DELETE') {
    state.deleteCategory(Number(category.id))
    return sendJson(res, 204)
  }

  if (path === '/api/reports/recycle' && method === 'GET') return sendJson(res, 200, state.listRecycle())
  if (path === '/api/reports/move' && method === 'POST') {
    const ids = Array.isArray(body.ids) ? body.ids.map(Number) : []
    return sendJson(res, 200, state.moveReports(ids, (body.categoryId as number | null) ?? null))
  }
  if (path === '/api/reports' && method === 'GET') return sendJson(res, 200, state.listReports())
  if (path === '/api/reports' && method === 'POST') {
    return sendJson(res, 200, state.createReport(body as { name?: string; description?: string; categoryId?: number | null; kind?: string; entryPath?: string | null }))
  }

  const restore = matchPath(path, '/api/reports/:id/restore')
  if (restore && method === 'POST') {
    state.restoreReport(Number(restore.id))
    return sendJson(res, 204)
  }
  const purge = matchPath(path, '/api/reports/:id/purge')
  if (purge && method === 'DELETE') {
    state.purgeReport(Number(purge.id))
    return sendJson(res, 204)
  }
  if (path === '/api/reports/5/periods' && method === 'GET') return sendJson(res, 200, ['W-20261207'])
  const preview = matchPath(path, '/api/reports/:id/preview')
  if (preview && method === 'POST') {
    const result = state.previewReport(Number(preview.id))
    return result ? sendJson(res, 200, result) : sendJson(res, 404, { message: '报表不存在' })
  }
  const copyDatasets = matchPath(path, '/api/reports/:id/datasets/copy')
  if (copyDatasets && method === 'POST') {
    state.copyReportDatasets(Number(copyDatasets.id), Number(body.fromId))
    return sendJson(res, 204)
  }
  const reportDatasets = matchPath(path, '/api/reports/:id/datasets')
  if (reportDatasets && method === 'GET') return sendJson(res, 200, state.listReportDatasets(Number(reportDatasets.id)))
  const detach = matchPath(path, '/api/reports/:id/datasets/:datasetId')
  if (detach && method === 'DELETE') {
    state.detachDataset(Number(detach.id), Number(detach.datasetId))
    return sendJson(res, 204)
  }
  const report = matchPath(path, '/api/reports/:id')
  if (report && method === 'GET') {
    const found = state.getReport(Number(report.id))
    return found ? sendJson(res, 200, found) : sendJson(res, 404, { message: '报表不存在' })
  }
  if (report && method === 'PUT') {
    const saved = state.updateReport(Number(report.id), body as { name?: string; template?: Template | null })
    return saved ? sendJson(res, 200, saved) : sendJson(res, 404, { message: '报表不存在' })
  }
  if (report && method === 'DELETE') {
    state.deleteReport(Number(report.id))
    return sendJson(res, 204)
  }

  if (path === '/api/datasources/test' && method === 'POST') return sendJson(res, 200, { message: '连接成功（模拟数据）' })
  if (path === '/api/datasources' && method === 'GET') return sendJson(res, 200, state.listDatasources())
  if (path === '/api/datasources' && method === 'POST') return sendJson(res, 200, state.createDatasource(body as Partial<Datasource>))
  const sourceTest = matchPath(path, '/api/datasources/:id/test')
  if (sourceTest && method === 'POST') return sendJson(res, 200, { message: '连接成功（模拟数据）' })
  const tables = matchPath(path, '/api/datasources/:id/tables')
  if (tables && method === 'GET') return sendJson(res, 200, state.listTables())
  const columns = matchPath(path, '/api/datasources/:id/columns')
  if (columns && method === 'GET') return sendJson(res, 200, state.listColumns(url.searchParams.get('table') || ''))
  const source = matchPath(path, '/api/datasources/:id')
  if (source && method === 'PUT') {
    const saved = state.updateDatasource(Number(source.id), body as Partial<Datasource>)
    return saved ? sendJson(res, 200, saved) : sendJson(res, 404, { message: '数据源不存在' })
  }
  if (source && method === 'DELETE') {
    state.deleteDatasource(Number(source.id))
    return sendJson(res, 204)
  }

  if (path === '/api/datasets' && method === 'GET') return sendJson(res, 200, state.listDatasets())
  if (path === '/api/datasets' && method === 'POST') {
    return sendJson(res, 200, state.createDataset(body as { name?: string; datasourceId?: number | null; sql?: string; kind?: string; reportId?: number }))
  }
  const run = matchPath(path, '/api/datasets/:id/run')
  if (run && method === 'POST') {
    const id = Number(run.id)
    const aux = mpoAuxRows(id)
    if (aux) {
      const rows = applyMpoRunBodyFilter(id, aux, body as Record<string, string>)
      return sendJson(res, 200, { rows, columns: Object.keys(rows[0] ?? {}), truncated: false })
    }
    if ((id >= 6 && id <= 14) || (id >= 148 && id <= 152)) {
      const rows = applyMpoRunBodyFilter(id, boardRows(id), body as Record<string, string>)
      return sendJson(res, 200, { rows, columns: Object.keys(rows[0] ?? {}), truncated: false })
    }
    const dataset = state.listDatasets().find((item) => item.id === Number(run.id))
    if (!dataset) return sendJson(res, 404, { message: '数据集不存在' })
    const stored = {
      id: dataset.id,
      name: dataset.name,
      datasourceId: dataset.datasourceId,
      sql: dataset.sql,
      kind: dataset.kind || 'sql',
      reportId: null,
    }
    return sendJson(res, 200, state.runDataset(stored, url.searchParams, body as Record<string, string | null>))
  }
  const dataset = matchPath(path, '/api/datasets/:id')
  if (dataset && method === 'PUT') {
    const saved = state.updateDataset(Number(dataset.id), body as { name?: string; sql?: string })
    return saved ? sendJson(res, 200, saved) : sendJson(res, 404, { message: '数据集不存在' })
  }
  if (dataset && method === 'DELETE') {
    state.deleteDataset(Number(dataset.id))
    return sendJson(res, 204)
  }
  return false
}
