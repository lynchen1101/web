import type {
  AskAnswer,
  AskMetric,
  Category,
  Dataset,
  Datasource,
  PreviewResult,
  QueryResult,
  ReportConfigParam,
  ReportDetail,
  ReportSummary,
  Template,
} from './types'

function readBody(text: string): { message?: string } | null {
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return { message: text }
  }
}

const apiOrigin = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? ''

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${apiOrigin}${url}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
  })
  if (response.status === 204) {
    return undefined as T
  }
  const text = await response.text()
  const body = readBody(text)
  if (!response.ok) {
    throw new Error(body?.message || response.statusText || '请求失败')
  }
  return body as T
}

export const api = {
  listReports: () => request<ReportSummary[]>('/api/reports'),
  createReport: (name: string, description: string, categoryId?: number | null, kind?: string | null, entryPath?: string | null) =>
    request<ReportDetail>('/api/reports', {
      method: 'POST',
      body: JSON.stringify({ name, description, categoryId: categoryId ?? null, kind: kind ?? 'sheet', entryPath: entryPath ?? null }),
    }),
  getReport: (id: number) => request<ReportDetail>(`/api/reports/${id}`),
  reportPeriods: (id: number) => request<string[]>(`/api/reports/${id}/periods`),
  updateReport: (id: number, payload: { name: string; description?: string | null; template?: Template | null; kind?: string | null; entryPath?: string | null }) =>
    request<ReportDetail>(`/api/reports/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteReport: (id: number) => request<void>(`/api/reports/${id}`, { method: 'DELETE' }),
  listRecycle: () => request<ReportSummary[]>('/api/reports/recycle'),
  restoreReport: (id: number) => request<void>(`/api/reports/${id}/restore`, { method: 'POST' }),
  purgeReport: (id: number) => request<void>(`/api/reports/${id}/purge`, { method: 'DELETE' }),
  moveReports: (ids: number[], categoryId: number | null) =>
    request<{ message: string }>('/api/reports/move', { method: 'POST', body: JSON.stringify({ ids, categoryId }) }),
  listCategories: () => request<Category[]>('/api/reports/categories'),
  createCategory: (name: string, parentId?: number | null) =>
    request<Category>('/api/reports/categories', { method: 'POST', body: JSON.stringify({ name, parentId: parentId ?? null }) }),
  renameCategory: (id: number, name: string) =>
    request<Category>(`/api/reports/categories/${id}`, { method: 'PUT', body: JSON.stringify({ name }) }),
  deleteCategory: (id: number) => request<void>(`/api/reports/categories/${id}`, { method: 'DELETE' }),
  listReportParams: () => request<ReportConfigParam[]>('/api/report-params'),
  createReportParam: (payload: { paramCode: string; paramName: string; paramValue?: string | null }) =>
    request<ReportConfigParam>('/api/report-params', { method: 'POST', body: JSON.stringify(payload) }),
  updateReportParam: (
    id: number,
    payload: { paramCode: string; paramName: string; paramValue?: string | null },
  ) => request<ReportConfigParam>(`/api/report-params/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteReportParam: (id: number) => request<void>(`/api/report-params/${id}`, { method: 'DELETE' }),
  previewReport: (id: number, params: Record<string, string> = {}) =>
    request<PreviewResult>(`/api/reports/${id}/preview`, {
      method: 'POST',
      body: JSON.stringify({ params }),
    }),
  listDatasources: () => request<Datasource[]>('/api/datasources'),
  createDatasource: (payload: Record<string, string>) =>
    request<Datasource>('/api/datasources', { method: 'POST', body: JSON.stringify(payload) }),
  updateDatasource: (id: number, payload: Record<string, string>) =>
    request<Datasource>(`/api/datasources/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteDatasource: (id: number) => request<void>(`/api/datasources/${id}`, { method: 'DELETE' }),
  testDatasource: (id: number) => request<{ message: string }>(`/api/datasources/${id}/test`, { method: 'POST' }),
  testDraft: (payload: Record<string, string>) =>
    request<{ message: string }>('/api/datasources/test', { method: 'POST', body: JSON.stringify(payload) }),
  listTables: (id: number) => request<string[]>(`/api/datasources/${id}/tables`),
  listColumns: (id: number, table: string) =>
    request<string[]>(`/api/datasources/${id}/columns?table=${encodeURIComponent(table)}`),
  listDatasets: () => request<Dataset[]>('/api/datasets'),
  listReportDatasets: (reportId: number) => request<Dataset[]>(`/api/reports/${reportId}/datasets`),
  detachDataset: (reportId: number, datasetId: number) =>
    request<void>(`/api/reports/${reportId}/datasets/${datasetId}`, { method: 'DELETE' }),
  copyReportDatasets: (reportId: number, fromId: number) =>
    request<void>(`/api/reports/${reportId}/datasets/copy`, { method: 'POST', body: JSON.stringify({ fromId }) }),
  createDataset: (payload: { name: string; datasourceId?: number | null; sql: string; kind?: string; reportId?: number }) =>
    request<Dataset>('/api/datasets', { method: 'POST', body: JSON.stringify(payload) }),
  updateDataset: (id: number, payload: { name: string; datasourceId?: number | null; sql: string; kind?: string }) =>
    request<Dataset>(`/api/datasets/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteDataset: (id: number) => request<void>(`/api/datasets/${id}`, { method: 'DELETE' }),
  askCatalog: () => request<{
    metrics: AskMetric[]
    description?: string
  }>('/api/ask/catalog'),
  askData: (question: string) =>
    request<AskAnswer>('/api/ask', {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),
  runDataset: (
    id: number,
    params?: Record<string, string>,
    body?: Record<string, string | null>,
  ) => {
    const query = params && Object.keys(params).length ? `?${new URLSearchParams(params).toString()}` : ''
    return request<QueryResult>(`/api/datasets/${id}/run${query}`, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    })
  },
}

export async function downloadReport(id: number, kind: 'excel' | 'pdf' = 'excel', params: Record<string, string> = {}) {
  const response = await fetch(`${apiOrigin}/api/reports/${id}/${kind === 'pdf' ? 'pdf' : 'export'}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ params }),
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new Error(body.message || '导出失败')
  }
  const blob = await response.blob()
  const header = response.headers.get('Content-Disposition') || ''
  const matched = header.match(/filename\*=UTF-8''([^;]+)/)
  const filename = matched ? decodeURIComponent(matched[1]) : kind === 'pdf' ? 'report.pdf' : 'report.xlsx'
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
