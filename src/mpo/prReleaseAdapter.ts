type RawRow = Record<string, unknown>

export type GrainRow = {
  grain: string
  series_key: string
  bucket_key: string
  sort_no: number
  metric_num: number | null
  metric_num2: number
  metric_text: string | null
  attrs: Record<string, unknown>
}

function parseAttrs(raw: unknown): Record<string, unknown> {
  if (raw == null) return {}
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>
  if (typeof raw === 'string' && raw.trim()) {
    try {
      return JSON.parse(raw) as Record<string, unknown>
    } catch {
      return {}
    }
  }
  return {}
}

function mapGrainRow(r: RawRow): GrainRow {
  const metricRaw = r.metric_num
  const metricNum =
    metricRaw == null || metricRaw === ''
      ? null
      : Number(metricRaw)
  return {
    grain: String(r.grain || '').trim(),
    series_key: String(r.series_key || '').trim(),
    bucket_key: String(r.bucket_key || '').trim(),
    sort_no: Number(r.sort_no) || 0,
    metric_num: metricNum != null && Number.isFinite(metricNum) ? metricNum : null,
    metric_num2: Number(r.metric_num2) || 0,
    metric_text: r.metric_text != null && String(r.metric_text) !== '' ? String(r.metric_text) : null,
    attrs: parseAttrs(r.attrs),
  }
}

/** 将数据集 SQL 产出的 grain 行映射为看板结构（计算已在库内完成） */
export function mapPrReleaseGrainRows(rawRows: RawRow[]): GrainRow[] {
  return (rawRows || []).map(mapGrainRow).filter((r) => Boolean(r.grain))
}

export function mergePrReleaseGrainRows(...parts: RawRow[][]): GrainRow[] {
  return mapPrReleaseGrainRows(parts.flat())
}

/** @deprecated 使用 mergePrReleaseGrainRows(map from SQL) */
export function prReleaseToGrainRows(rawRows: RawRow[]): GrainRow[] {
  return mapPrReleaseGrainRows(rawRows)
}