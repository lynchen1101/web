import type {
  AskAnswer,
  AskConversationDetail,
  AskConversationSummary,
  AskDocument,
  AskEvalCase,
  AskEvalRun,
  AskFavorite,
  AskMetric,
  AskRequestPayload,
  Category,
  Dataset,
  Datasource,
  PreviewResult,
  QueryResult,
  ReportDetail,
  ReportSummary,
  SemanticCheck,
  SemanticDefinition,
  SemanticMetricDetail,
  SemanticMetricSummary,
  SemanticOverview,
  SemanticRelease,
  SemanticGlossaryDoc,
  SemanticGlossaryState,
  SemanticMetadataDoc,
  SemanticMetadataState,
  SchemaCatalog,
  SchemaTableDetail,
  SchemaTableList,
  LlmSettingsView,
  Template,
} from './types'

interface ApiErrorBody {
  message?: string
  errorCode?: string
  retryable?: boolean
  requestId?: string
}

export class ApiError extends Error {
  errorCode?: string
  retryable?: boolean
  requestId?: string

  constructor(message: string, body?: ApiErrorBody | null) {
    super(message)
    this.name = 'ApiError'
    this.errorCode = body?.errorCode
    this.retryable = body?.retryable
    this.requestId = body?.requestId
  }
}

function readBody(text: string): ApiErrorBody | null {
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
    throw new ApiError(body?.message || response.statusText || '请求失败', body)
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
    version?: string
    semanticVersion?: string
    defaultTenant?: string
    defaultDatasourceId?: number
  }>('/api/ask/catalog'),
  askData: (payload: AskRequestPayload | string) =>
    request<AskAnswer>('/api/ask', {
      method: 'POST',
      body: JSON.stringify(typeof payload === 'string' ? { question: payload } : payload),
    }),
  askDataStream: async (
    payload: AskRequestPayload,
    onStage?: (stage: { stage: string; message: string }) => void,
  ) => {
    const response = await fetch(`${apiOrigin}/api/ask/stream`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!response.ok || !response.body) {
      return request<AskAnswer>('/api/ask', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
    }
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let answer: AskAnswer | null = null
    let streamError: ApiErrorBody | null = null
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const chunks = buffer.split('\n\n')
      buffer = chunks.pop() || ''
      for (const chunk of chunks) {
        const event = chunk.split('\n').find(line => line.startsWith('event:'))?.slice(6).trim() || 'message'
        const dataLine = chunk.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('')
        if (!dataLine) continue
        const data = JSON.parse(dataLine)
        if (event === 'stage' && onStage) onStage(data)
        if (event === 'result') answer = data as AskAnswer
        if (event === 'error') streamError = { ...(data || {}), message: data?.message || '问数失败' }
      }
    }
    if (streamError) throw new ApiError(streamError.message || '问数失败', streamError)
    if (!answer) throw new Error('问数超时，请再试一次')
    return answer
  },
  listAskConversations: () => request<AskConversationSummary[]>('/api/ask/conversations'),
  getAskConversation: (id: string) => request<AskConversationDetail>(`/api/ask/conversations/${encodeURIComponent(id)}`),
  deleteAskConversation: (id: string) => request<void>(`/api/ask/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  saveAskFeedback: (id: string, payload: { feedback: string; note?: string }) =>
    request<{ id: string; feedback?: string | null }>(`/api/ask/messages/${encodeURIComponent(id)}/feedback`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listAskFavorites: () => request<AskFavorite[]>('/api/ask/favorites'),
  addAskFavorite: (question: string) =>
    request<AskFavorite>('/api/ask/favorites', { method: 'POST', body: JSON.stringify({ question }) }),
  deleteAskFavorite: (id: string) => request<void>(`/api/ask/favorites/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listAskEvalCases: () => request<AskEvalCase[]>('/api/ask/eval/cases'),
  listAskEvalRuns: () => request<AskEvalRun[]>('/api/ask/eval/runs'),
  getAskEvalRun: (id: string) => request<AskEvalRun>(`/api/ask/eval/runs/${encodeURIComponent(id)}`),
  runAskEval: () => request<AskEvalRun>('/api/ask/eval/run', { method: 'POST' }),
  startAskEval: () => request<AskEvalRun>('/api/ask/eval/run-async', { method: 'POST' }),
  listAskDocuments: () => request<AskDocument[]>('/api/ask/documents'),
  saveAskDocument: (payload: Partial<AskDocument> & { title: string; content: string }) =>
    payload.id
      ? request<AskDocument>(`/api/ask/documents/${encodeURIComponent(payload.id)}`, { method: 'PUT', body: JSON.stringify(payload) })
      : request<AskDocument>('/api/ask/documents', { method: 'POST', body: JSON.stringify(payload) }),
  deleteAskDocument: (id: string) => request<void>(`/api/ask/documents/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getLlmSettings: () => request<LlmSettingsView>('/api/ask/llm'),
  saveLlmSettings: (payload: { baseUrl: string; apiKey: string; model: string }) =>
    request<LlmSettingsView>('/api/ask/llm', { method: 'PUT', body: JSON.stringify(payload) }),
  testLlmSettings: (payload: { baseUrl: string; apiKey: string; model: string }) =>
    request<{ ok: boolean; message: string }>('/api/ask/llm/test', { method: 'POST', body: JSON.stringify(payload) }),
  semanticOverview: () => request<SemanticOverview>('/api/semantic/overview'),
  listSemanticMetrics: (params: { status?: string; domain?: string; q?: string } = {}) => {
    const query = new URLSearchParams()
    if (params.status) query.set('status', params.status)
    if (params.domain) query.set('domain', params.domain)
    if (params.q) query.set('q', params.q)
    const suffix = query.toString() ? `?${query.toString()}` : ''
    return request<SemanticMetricSummary[]>(`/api/semantic/metrics${suffix}`)
  },
  createSemanticMetric: (payload: { id: string; title: string; domain: string }) =>
    request<SemanticMetricDetail>('/api/semantic/metrics', { method: 'POST', body: JSON.stringify(payload) }),
  getSemanticMetric: (id: string) => request<SemanticMetricDetail>(`/api/semantic/metrics/${id}`),
  saveSemanticMetric: (id: string, definition: SemanticDefinition) =>
    request<SemanticMetricDetail>(`/api/semantic/metrics/${id}`, { method: 'PUT', body: JSON.stringify(definition) }),
  deleteSemanticMetric: (id: string) => request<void>(`/api/semantic/metrics/${id}`, { method: 'DELETE' }),
  reviseSemanticMetric: (id: string) =>
    request<SemanticMetricDetail>(`/api/semantic/metrics/${id}/revise`, { method: 'POST' }),
  validateSemanticMetric: (id: string) =>
    request<{ ok: boolean; status: string; checks: SemanticCheck[] }>(`/api/semantic/metrics/${id}/validate`, { method: 'POST' }),
  compileSemanticExample: (id: string, exampleId: string) =>
    request<AskAnswer>(`/api/semantic/metrics/${id}/examples/${encodeURIComponent(exampleId)}/compile`, { method: 'POST' }),
  previewSemanticExample: (id: string, exampleId: string) =>
    request<AskAnswer>(`/api/semantic/metrics/${id}/examples/${encodeURIComponent(exampleId)}/preview`, { method: 'POST' }),
  publishSemanticMetric: (id: string) =>
    request<{ metricId: string; status: string; version: string }>(`/api/semantic/metrics/${id}/publish`, { method: 'POST' }),
  listSemanticReleases: () => request<SemanticRelease[]>('/api/semantic/releases'),
  getSemanticRelease: (version: string) => request<SemanticRelease>(`/api/semantic/releases/${version}`),
  rollbackSemanticRelease: (version: string) =>
    request<{ version: string; restoredFrom: string }>(`/api/semantic/releases/${version}/rollback`, { method: 'POST' }),
  disableSemanticMetric: (id: string) =>
    request<{ metricId: string; status: string; version: string }>(`/api/semantic/metrics/${id}/disable`, { method: 'POST' }),
  enableSemanticMetric: (id: string) =>
    request<SemanticMetricDetail>(`/api/semantic/metrics/${id}/enable`, { method: 'POST' }),
  getSemanticGlossary: () => request<SemanticGlossaryState>('/api/semantic/glossary'),
  saveSemanticGlossary: (payload: SemanticGlossaryDoc) =>
    request<SemanticGlossaryState>('/api/semantic/glossary', { method: 'PUT', body: JSON.stringify(payload) }),
  validateSemanticGlossary: () =>
    request<{ ok: boolean; checks: SemanticCheck[] }>('/api/semantic/glossary/validate', { method: 'POST' }),
  publishSemanticGlossary: () =>
    request<{ version: string; summary: string }>('/api/semantic/glossary/publish', { method: 'POST' }),
  getSemanticMetadata: () => request<SemanticMetadataState>('/api/semantic/metadata'),
  saveSemanticMetadata: (payload: SemanticMetadataDoc) =>
    request<SemanticMetadataState>('/api/semantic/metadata', { method: 'PUT', body: JSON.stringify(payload) }),
  validateSemanticMetadata: () =>
    request<{ ok: boolean; checks: SemanticCheck[] }>('/api/semantic/metadata/validate', { method: 'POST' }),
  publishSemanticMetadata: () =>
    request<{ version: string; summary: string }>('/api/semantic/metadata/publish', { method: 'POST' }),
  getSchemaCatalog: (datasourceId: number) =>
    request<SchemaCatalog>(`/api/semantic/metadata/catalog?datasourceId=${datasourceId}`),
  getSchemaTables: (datasourceId: number, schema: string, q?: string) => {
    const query = new URLSearchParams({ datasourceId: String(datasourceId), schema })
    if (q) query.set('q', q)
    return request<SchemaTableList>(`/api/semantic/metadata/catalog/tables?${query.toString()}`)
  },
  getSchemaTable: (datasourceId: number, schema: string, table: string) => {
    const query = new URLSearchParams({ datasourceId: String(datasourceId), schema, table })
    return request<SchemaTableDetail>(`/api/semantic/metadata/catalog/table?${query.toString()}`)
  },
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
    throw new ApiError(body.message || '导出失败', body)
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
