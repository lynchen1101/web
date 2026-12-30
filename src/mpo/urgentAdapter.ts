import type { GrainRow } from './prReleaseAdapter'

function parseAttrs(raw: unknown): Record<string, unknown> {
  if (raw == null || raw === '') return {}
  if (typeof raw === 'object') return raw as Record<string, unknown>
  try {
    return JSON.parse(String(raw)) as Record<string, unknown>
  } catch {
    return {}
  }
}

function norm(rows: GrainRow[]) {
  return (rows || []).map((r) => ({ ...r, attrs: parseAttrs(r.attrs) }))
}

function byGrain(rows: GrainRow[]) {
  const m: Record<string, GrainRow[]> = {}
  rows.forEach((r) => {
    if (!m[r.grain]) m[r.grain] = []
    m[r.grain].push(r)
  })
  return m
}

function sorted(list: GrainRow[]) {
  return list.slice().sort((a, b) => (a.sort_no || 0) - (b.sort_no || 0))
}

export function mapUrgentGrainRow(r: Record<string, unknown>): GrainRow {
  return {
    grain: String(r.grain ?? ''),
    series_key: String(r.series_key ?? ''),
    bucket_key: String(r.bucket_key ?? ''),
    sort_no: Number(r.sort_no) || 0,
    metric_num: r.metric_num == null || r.metric_num === '' ? null : Number(r.metric_num),
    metric_num2: Number(r.metric_num2) || 0,
    metric_text: r.metric_text == null ? null : String(r.metric_text),
    attrs: parseAttrs(r.attrs),
  }
}

export type UrgentMonthSpec = { name: string; count: number; planners: number }
export type UrgentDetailRow = { month: string; name: string; count: number }

export type UrgentPayload = {
  kpi: string
  meta: string
  chartMax: number
  specs: UrgentMonthSpec[]
  detail: UrgentDetailRow[]
  empty: boolean
}

/** 与 BoardAssembler.buildUrgentPayload 一致 */
export function urgentBuildPayload(rows: GrainRow[]): UrgentPayload {
  const g = byGrain(norm(rows))
  const specs = sorted(g.month_stat || []).map((r) => ({
    name: r.bucket_key,
    count: Number(r.metric_num),
    planners: Number(r.metric_num2),
  }))
  const detail = sorted(g.table_row || []).map((r) => ({
    month: r.bucket_key,
    name: String(r.metric_text ?? ''),
    count: Number(r.metric_num),
  }))
  const last = specs[specs.length - 1]
  const maxCount = Math.max(...specs.map((s) => s.count), 0)
  const chartMax = Math.max(10, Math.ceil(maxCount * 1.15))
  return {
    kpi: last ? String(last.count) : '—',
    meta: last ? `${last.name} · ${last.planners}位计划员` : '',
    chartMax,
    specs,
    detail,
    empty: !specs.length && !detail.length,
  }
}

export function urgentSpecTotalCount(specs: UrgentMonthSpec[]) {
  return specs.reduce((sum, spec) => sum + spec.count, 0)
}