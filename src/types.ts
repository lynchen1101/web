export type { Template } from './grid'
import type { Template } from './grid'

export interface ReportSummary {
  id: number
  name: string
  description?: string | null
  updatedAt: string
  categoryId?: number | null
  deletedAt?: string | null
  kind?: 'sheet' | 'board' | string | null
  entryPath?: string | null
}

export interface ReportDetail extends ReportSummary {
  template: Template
}

export interface Datasource {
  id: number
  name: string
  jdbcUrl: string
  username: string
  driverClass: string
}

export interface Dataset {
  id: number
  name: string
  datasourceId: number
  datasourceName?: string | null
  sql: string
  kind?: 'sql' | 'api' | 'csv' | 'bean' | string
  params?: string[]
}

export interface Category {
  id: number
  name: string
  sortNo: number
  parentId?: number | null
}

export interface QueryResult {
  columns: string[]
  rows: Record<string, unknown>[]
  truncated: boolean
}

export interface ChartView {
  title: string
  type: 'bar' | 'line' | 'pie'
  dataset: string
  categories: string[]
  values: number[]
}

export interface PreviewResult {
  template: Template
  charts: ChartView[]
}

export interface AskMetric {
  id: string
  title: string
  domain: string
  certified: boolean
  formula: string
  reportName?: string
  table?: string
  sampleQuestions?: string[]
}

export interface AskClarification {
  type: 'metric' | 'table' | 'time' | string
  id: string
  title: string
  subtitle?: string
  schema?: string
  name?: string
}

export interface AskCandidateTable {
  schema?: string
  name?: string
  comment?: string
  score?: number
  matchedColumns?: Array<{ name?: string; comment?: string }>
  [key: string]: unknown
}

export interface AskToolError {
  tool: string
  code: string
  message: string
  retryable?: boolean
}

export interface AskHistoryItem {
  role: 'user' | 'assistant'
  text: string
  metricId?: string
  period?: string
  sql?: string
  table?: string
  certified?: boolean
}

export interface AskRequestPayload {
  question: string
  conversationId?: string
  history?: AskHistoryItem[]
  clarification?: {
    type: string
    id: string
    schema?: string
    name?: string
  }
  datasourceId?: number
  tenantId?: string
  confirmSql?: boolean
  sql?: string
  previewId?: string
  semanticVersion?: string
}

export interface AskAnswer {
  queryId: string
  question: string
  matched: boolean
  conclusion: string
  kind?: string
  runtime?: string
  agent?: string
  conversationId?: string
  needsClarification?: boolean
  needsSqlConfirm?: boolean
  needsExploration?: boolean
  explorationAvailable?: boolean
  missingFields?: string[]
  candidates?: AskCandidateTable[]
  toolErrors?: AskToolError[]
  requestId?: string
  resolvedQuestion?: string
  fromDocuments?: boolean
  relatedDocuments?: Array<{ id: string; title: string; tags?: string; snippet?: string }>
  sqlExamples?: Array<{ id?: string; question: string; sql: string; score?: number }>
  datasourceId?: number
  clarifications?: AskClarification[]
  selectedTable?: { schema?: string; name?: string }
  formula?: string
  period?: string
  tenantId?: string
  certified?: boolean
  caveats?: string[]
  sql?: string
  previewId?: string
  columns?: string[]
  rows?: Record<string, unknown>[]
  rowCount?: number
  truncated?: boolean
  llmEnabled?: boolean
  metric?: AskMetric
  suggestions?: AskMetric[]
  sampleQuestions?: string[]
  semanticVersion?: string
  metricId?: string
  exampleId?: string
  semanticQuery?: Record<string, unknown>
  params?: Record<string, string>
  assistantMessageId?: string
  knowledgeSources?: Array<{
    id?: string
    title?: string
    section?: string
    scope?: string
    source?: string
    path?: string
  }>
}

export interface AskConversationSummary {
  id: string
  title: string
  createdAt?: string
  updatedAt?: string
}

export interface AskStoredMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  answer?: AskAnswer
  pendingQuestion?: string
  error?: string
  feedback?: 'up' | 'down' | null
  feedbackNote?: string
}

export interface AskConversationDetail extends AskConversationSummary {
  messages: AskStoredMessage[]
}

export interface AskFavorite {
  id: string
  question: string
  createdAt?: string
}

export interface AskEvalCase {
  id: string
  question: string
  expectMetricId?: string
  enabled?: boolean
}

export interface AskEvalRun {
  id: string
  startedAt?: string
  finishedAt?: string | null
  running?: boolean
  total: number
  passed: number
  cases?: Array<{
    id: string
    question: string
    expectMetricId?: string
    passed: boolean
    metricId?: string
    period?: string
    queryId?: string
    reason?: string
    kind?: string
    runtime?: string
    sqlSafe?: boolean
    needsClarification?: boolean
    needsSqlConfirm?: boolean
  }>
}

export interface SemanticExample {
  id: string
  question: string
  semanticQuery?: Record<string, unknown>
}

export interface SemanticDefinition {
  id: string
  title: string
  domain: string
  certified: boolean
  reportId?: number | null
  reportName?: string
  datasetId?: number | null
  datasetName?: string
  schema: string
  table: string
  aliases: string[]
  formula: string
  unit: string
  periodKind: string
  sampleQuestions?: string[]
  compileStrategy: string
  compileSql?: string
  latestPeriodSql?: string
  examples: SemanticExample[]
}

export interface AskDocument {
  id: string
  title: string
  tags?: string
  content: string
  enabled?: boolean
  createdAt?: string
  updatedAt?: string
}

export interface SemanticMetricSummary {
  id: string
  title: string
  domain: string
  status: string
  certified: boolean
  publishedVersion?: string | null
  everPublished?: boolean
  updatedAt?: string
  formula?: string
  unit?: string
}

export interface SemanticMetricDetail extends SemanticMetricSummary {
  definition: SemanticDefinition
  published?: SemanticDefinition
  editable: boolean
}

export interface SemanticOverview {
  publishedVersion?: string | null
  counts: Record<string, number>
  pending: Array<{ metricId: string; status: string; reason: string }>
}

export interface SemanticCheck {
  name: string
  ok: boolean
  message?: string
}

export interface SemanticRelease {
  version: string
  summary: string
  publisher: string
  publishedAt?: string
  current?: boolean
  metrics?: Array<{ id: string; title: string; domain: string; formula: string }>
}

export interface SemanticTerm {
  term: string
  definition: string
  metricId?: string
}

export interface SemanticTimePhrase {
  id: string
  phrases: string[]
  resolve: string
  pattern?: string
}

export interface SemanticGlossaryDoc {
  terms: SemanticTerm[]
  aliases: {
    metrics: Record<string, string[]>
    dimensions: Record<string, string[]>
  }
  time: SemanticTimePhrase[]
}

export interface SemanticGlossaryState {
  publishedVersion?: string | null
  published: SemanticGlossaryDoc
  draft: SemanticGlossaryDoc
  dirty: boolean
}

export interface SemanticTableMeta {
  schema: string
  name: string
  tenantColumn: string
  periodColumn: string
  snapshotColumn: string
  periodKind: string
  sensitiveColumns: string[]
}

export interface SemanticBlockedTable {
  datasourceId?: number
  schema: string
  name: string
}

export interface SemanticMetadataDoc {
  defaultTenant: string
  defaultDatasourceId: number
  defaultDateRange: { start: string; end: string }
  piiColumns: string[]
  tables: SemanticTableMeta[]
  blockedTables: SemanticBlockedTable[]
}

export interface SemanticMetadataState {
  publishedVersion?: string | null
  published: SemanticMetadataDoc
  draft: SemanticMetadataDoc
  dirty: boolean
}

export interface LlmSettingsView {
  baseUrl: string
  model: string
  apiKeySet: boolean
  enabled: boolean
  saved: boolean
}

export interface SchemaCatalog {
  datasourceId: number
  datasourceName: string
  dialect: string
  schemas: Array<{ name: string; tableCount: number }>
}

export interface SchemaTableSummary {
  name: string
  type: string
  comment?: string | null
  estimatedRows?: number | null
}

export interface SchemaTableList {
  datasourceId: number
  datasourceName: string
  dialect: string
  schema: string
  tables: SchemaTableSummary[]
}

export interface SchemaColumn {
  ordinal: number
  name: string
  type: string
  nullable: boolean
  defaultValue?: string | null
  comment?: string | null
  primaryKey: boolean
}

export interface SchemaConstraint {
  name: string
  type: string
  definition: string
  columns: string[]
}

export interface SchemaIndex {
  name: string
  unique: boolean
  primary: boolean
  definition: string
  columns: string[]
}

export interface SchemaRelation {
  name: string
  direction: 'outgoing' | 'incoming' | string
  fromSchema: string
  fromTable: string
  toSchema: string
  toTable: string
  fromColumns: string[]
  toColumns: string[]
  definition: string
}

export interface SchemaCommentRelation {
  column: string
  target: string
  comment: string
}

export interface SchemaTableDetail {
  datasourceId: number
  datasourceName: string
  dialect: string
  schema: string
  name: string
  type: string
  comment?: string | null
  estimatedRows?: number | null
  columns: SchemaColumn[]
  constraints: SchemaConstraint[]
  indexes: SchemaIndex[]
  relations: SchemaRelation[]
  commentRelations: SchemaCommentRelation[]
}
