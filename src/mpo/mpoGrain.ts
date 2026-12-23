type RawRow = Record<string, unknown>

export type MpoGrainRow = {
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

export function mapMpoGrainRows(rawRows: RawRow[]): MpoGrainRow[] {
  return (rawRows || [])
    .map((r) => {
      const metricRaw = r.metric_num
      const metricNum =
        metricRaw == null || metricRaw === '' ? null : Number(metricRaw)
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
    })
    .filter((r) => Boolean(r.grain))
}