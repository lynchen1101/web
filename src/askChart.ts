export type AskChartKind = 'bar' | 'line' | 'pie'

export type AskChartModel = {
  kind: AskChartKind
  labelKey: string
  valueKeys: string[]
  labels: string[]
  series: Array<{ name: string; data: number[] }>
}

function asNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() && !Number.isNaN(Number(value.replace(/,/g, '')))) {
    return Number(value.replace(/,/g, ''))
  }
  return null
}

function looksLikeTime(key: string, values: unknown[]) {
  const name = key.toLowerCase()
  if (/(date|time|period|month|week|day|日期|期次|月份|周)/.test(name)) return true
  return values.slice(0, 6).every(value => /^\d{4}[-/年]?\d{1,2}/.test(String(value ?? '')))
}

export function inferAskChart(
  columns: string[] | undefined,
  rows: Record<string, unknown>[] | undefined,
  question = '',
): AskChartModel | null {
  if (!columns?.length || !rows?.length || rows.length < 2) return null
  const numericKeys = columns.filter(col => rows.some(row => asNumber(row[col]) != null) && rows.every(row => row[col] == null || asNumber(row[col]) != null))
  const labelKeys = columns.filter(col => !numericKeys.includes(col))
  const labelKey = labelKeys[0] || columns[0]
  const valueKeys = numericKeys.filter(col => col !== labelKey).slice(0, 3)
  if (!labelKey || !valueKeys.length) return null
  const labels = rows.map(row => String(row[labelKey] ?? '—'))
  const series = valueKeys.map(key => ({
    name: key,
    data: rows.map(row => asNumber(row[key]) ?? 0),
  }))
  const wantsPie = /占比|构成|比例/.test(question) && rows.length <= 8 && valueKeys.length === 1
  const wantsLine = /趋势|走势|按日|按周|按月/.test(question) || looksLikeTime(labelKey, rows.map(row => row[labelKey]))
  return {
    kind: wantsPie ? 'pie' : wantsLine ? 'line' : 'bar',
    labelKey,
    valueKeys,
    labels,
    series,
  }
}

export function downloadAskCsv(filename: string, columns: string[], rows: Record<string, unknown>[]) {
  const escape = (value: unknown) => {
    const text = value == null ? '' : String(value)
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  const lines = [columns.map(escape).join(',')]
  for (const row of rows) {
    lines.push(columns.map(col => escape(row[col])).join(','))
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
