export type ManualRpRow = {
  invoice_id: string
  status: string
  organization_code: string
  material: string
  suggested_planned_quantity: number
  ctp_request_date: string
}

export type ManualRpMonthRow = {
  month: string
  lines: number
  docs: number
  qty: number
}

export function mapManualRpRow(r: Record<string, unknown>): ManualRpRow {
  return {
    invoice_id: String(r.invoice_id ?? '').trim(),
    status: String(r.status ?? '').trim(),
    organization_code: String(r.organization_code ?? '').trim(),
    material: String(r.material ?? '').trim(),
    suggested_planned_quantity: Number(r.suggested_planned_quantity) || 0,
    ctp_request_date: String(r.ctp_request_date ?? '').slice(0, 10),
  }
}

function monthKeyFromDate(ymd: string) {
  return ymd.length >= 7 ? ymd.slice(0, 7) : ''
}

/** 查询区间内每个自然月（含起止月），升序 */
export function enumerateMonths(startDate: string, endDate: string) {
  const start = startDate.slice(0, 10)
  const end = endDate.slice(0, 10)
  let y = Number(start.slice(0, 4))
  let m = Number(start.slice(5, 7))
  const ey = Number(end.slice(0, 4))
  const em = Number(end.slice(5, 7))
  const out: string[] = []
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
    m += 1
    if (m > 12) {
      m = 1
      y += 1
    }
  }
  return out
}

function distinctInvoiceCount(bucket: ManualRpRow[]) {
  return new Set(bucket.map((r) => r.invoice_id).filter(Boolean)).size
}

export function manualRpOrganizationOptions(rows: ManualRpRow[]) {
  return [...new Set(rows.map((r) => r.organization_code).filter(Boolean))].sort()
}

export function manualRpBuildDashboard(
  rows: ManualRpRow[],
  opts: { startDate: string; endDate: string },
) {
  const monthsOrder = enumerateMonths(opts.startDate, opts.endDate)
  const byMonth = new Map<string, ManualRpRow[]>()
  monthsOrder.forEach((mk) => byMonth.set(mk, []))
  rows.forEach((r) => {
    const mk = monthKeyFromDate(r.ctp_request_date)
    if (!mk || !byMonth.has(mk)) return
    byMonth.get(mk)!.push(r)
  })

  const monthly: ManualRpMonthRow[] = monthsOrder.map((month) => {
    const bucket = byMonth.get(month) || []
    const qty = bucket.reduce((s, r) => s + r.suggested_planned_quantity, 0)
    return {
      month,
      lines: bucket.length,
      docs: distinctInvoiceCount(bucket),
      qty,
    }
  })

  const docTotal = distinctInvoiceCount(rows)
  const materialTotal = new Set(rows.map((r) => r.material).filter(Boolean)).size
  const qtyTotal = rows.reduce((s, r) => s + r.suggested_planned_quantity, 0)
  const monthsActive = monthly.filter((m) => m.lines > 0).length

  const barHeights = monthly.map((m) => m.lines)
  const rawMax = Math.max(0, ...barHeights)
  const chartMax = rawMax > 0 ? Math.ceil(rawMax * 1.08) : 10

  return {
    empty: monthsOrder.length === 0,
    kpiLines: rows.length,
    meta: `${docTotal.toLocaleString('en-US')}张单据 · ${materialTotal.toLocaleString('en-US')}个物料 · ${monthsActive}个月有申请 · 需求数量 ${qtyTotal.toLocaleString('en-US')}`,
    monthly,
    chart: {
      categories: monthly.map((m) => m.month),
      data: barHeights,
      max: chartMax,
    },
  }
}