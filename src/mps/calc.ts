
/** Parse numeric value from number or formatted string (e.g. "19.8%", "1,234", "—"). */
export function parseNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback
  if (typeof value === 'string') {
    const normalized = value.trim().replace(/[,%＋+]/g, '').replace(/−/g, '-')
    if (!normalized || normalized === '—' || normalized === '-' || normalized === '--') return fallback
    const parsed = Number(normalized)
    return Number.isFinite(parsed) ? parsed : fallback
  }
  return fallback
}

export function parseNullableNumber(value: unknown): number | null {
  if (value == null) return null
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed || trimmed === '—' || trimmed === '-' || trimmed === '--') return null
    const parsed = parseNumber(trimmed, Number.NaN)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

export function round1(value: number) {
  return Math.round(value * 10) / 10
}

export function round2(value: number) {
  return Math.round(value * 100) / 100
}

export function fmtInt(value: number) {
  return Math.round(value).toLocaleString('en-US')
}

export function fmtSignedInt(value: number) {
  const sign = value > 0 ? '+' : ''
  return `${sign}${fmtInt(value)}`
}

export function fmtPct(value: number, digits = 1, signed = false) {
  const sign = signed && value > 0 ? '+' : ''
  return `${sign}${value.toFixed(digits)}%`
}

export function fmtPt(value: number) {
  return `${value.toFixed(2)} pt`
}

export function fmtRatio(value: number) {
  return fmtPct(value, 1, true)
}

export function fmtWeekDate(offsetWeeks: number, periodDate = '2026-11-30') {
  const matched = periodDate.match(/^(\d{4})-(\d{2})-(\d{2})/)
  const start = matched
    ? new Date(Number(matched[1]), Number(matched[2]) - 1, Number(matched[3]))
    : new Date(2026, 10, 30)
  start.setDate(start.getDate() + offsetWeeks * 7)
  const end = new Date(start)
  end.setDate(end.getDate() + 6)
  const mm = (date: Date) => String(date.getMonth() + 1).padStart(2, '0')
  const dd = (date: Date) => String(date.getDate()).padStart(2, '0')
  return `${mm(start)}/${dd(start)}~${mm(end)}/${dd(end)}`
}

/** Compare current vs previous value, returns 'up' | 'down' | 'flat' based on 10% threshold. */
export function compareCell(current: number, previous: number): 'up' | 'down' | 'flat' {
  if (current === previous) return 'flat'
  if (previous === 0) return current > 0 ? 'up' : 'flat'
  const ratio = (current - previous) / Math.abs(previous)
  if (ratio > 0.1) return 'up'
  if (ratio < -0.1) return 'down'
  return 'flat'
}

/** Distribute an integer total across weights, guaranteeing floor + remainder split exactly. */
export function distributeInt(total: number, weights: number[]): number[] {
  const sum = weights.reduce((acc, weight) => acc + weight, 0) || 1
  const raw = weights.map((weight) => (weight / sum) * total)
  const values = raw.map((value) => Math.floor(value))
  let remainder = total - values.reduce((acc, value) => acc + value, 0)
  const order = raw
    .map((value, index) => ({ index, frac: value - Math.floor(value) }))
    .sort((a, b) => b.frac - a.frac)
  for (let i = 0; i < order.length && remainder > 0; i += 1) {
    values[order[i].index] += 1
    remainder -= 1
  }
  return values
}
