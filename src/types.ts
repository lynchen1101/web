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
}

export interface ReportConfigParam {
  id: number
  paramCode: string
  paramName: string
  paramValue?: string | null
  createdBy?: string | null
  updatedBy?: string | null
  createdAt: string
  updatedAt: string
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

export interface AskAnswer {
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
  metric?: AskMetric
  suggestions?: AskMetric[]
}
