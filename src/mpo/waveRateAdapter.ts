export type WaveRateRow = {
  planning_period_code: string
  organization_code: string
  material: string
  material_category_lv1: string
  material_category_lv2: string
  material_category_lv3: string
  week_start: string
  bucket_qty: number
  source_code: string
  planner_code: string
}

export const WAVE_RULES = [
  '本期总量 = Σ RECEIVE[窗口起始日, 期次起始日] + Σ MRP_ADJ[期次起始日, 窗口结束日]',
  '上期总量 = 同一固定窗口内上一期次的本期总量（不得为月比较）',
  '单颗料号波动率 = |本期总量 - 上期总量| ÷ 上期总量（上期 ≤ 0 不计算）',
  '汇总：LV3 业务分层 → 单料号波动率算术平均；LV2/LV1 逐层取下层平均',
  '数据源：themetis_data.mrp_business_kpi_wave_rate',
] as const

export type WaveWindow = { key: string; start: string; end: string }

/** 期次所属自然月：当月 1 日至当月最后一日 */
export function waveCalendarMonthWindow(ymd: string): WaveWindow | null {
  const key = ymd.slice(0, 7)
  if (!/^\d{4}-\d{2}$/.test(key)) return null
  const [y, m] = key.split('-').map(Number)
  if (m < 1 || m > 12) return null
  const last = new Date(y, m, 0).getDate()
  return { key, start: `${key}-01`, end: `${key}-${String(last).padStart(2, '0')}` }
}

export function mpoWaveDefaultRange() {
  return { start_date: '2026-10-01', end_date: '2026-12-31' }
}

export function mapWaveRateRow(r: Record<string, unknown>): WaveRateRow {
  return {
    planning_period_code: String(r.planning_period_code ?? '').trim(),
    organization_code: String(r.organization_code ?? '').trim(),
    material: String(r.material ?? '').trim(),
    material_category_lv1: String(r.material_category_lv1 ?? '').trim(),
    material_category_lv2: String(r.material_category_lv2 ?? '').trim(),
    material_category_lv3: String(r.material_category_lv3 ?? '').trim(),
    week_start: String(r.week_start ?? '').slice(0, 10),
    bucket_qty: Number(r.bucket_qty ?? 0) || 0,
    source_code: String(r.source_code ?? '').trim().toUpperCase(),
    planner_code: String(r.planner_code ?? '').trim(),
  }
}

function periodStartYmd(code: string): string | null {
  const m = code.match(/(\d{8})$/)
  if (!m) return null
  const s = m[1]
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`
}

function cmpDate(a: string, b: string) {
  return a.localeCompare(b)
}

function inClosedRange(d: string, from: string, to: string) {
  return cmpDate(d, from) >= 0 && cmpDate(d, to) <= 0
}

function windowForPeriodStart(periodStart: string) {
  return waveCalendarMonthWindow(periodStart)
}

export function windowsIntersectingRange(startDate: string, endDate: string) {
  const start = startDate.slice(0, 10)
  const end = endDate.slice(0, 10)
  let y = Number(start.slice(0, 4))
  let m = Number(start.slice(5, 7))
  const ey = Number(end.slice(0, 4))
  const em = Number(end.slice(5, 7))
  if (!y || !m || !ey || !em) return []
  const out: WaveWindow[] = []
  while (y < ey || (y === ey && m <= em)) {
    const win = waveCalendarMonthWindow(`${y}-${String(m).padStart(2, '0')}-01`)
    if (win) out.push(win)
    m += 1
    if (m > 12) {
      m = 1
      y += 1
    }
  }
  return out
}

/** 查询区间可能只落在各自然月中段，桶查询需覆盖整个自然月窗口 */
export function waveFetchDateSpan(startDate: string, endDate: string) {
  const wins = windowsIntersectingRange(startDate, endDate)
  if (!wins.length) return { start_date: startDate, end_date: endDate }
  return {
    start_date: wins.reduce((m, w) => (cmpDate(w.start, m) < 0 ? w.start : m), wins[0].start),
    end_date: wins.reduce((m, w) => (cmpDate(w.end, m) > 0 ? w.end : m), wins[0].end),
  }
}

function mean(nums: number[]) {
  if (!nums.length) return null
  return nums.reduce((a, b) => a + b, 0) / nums.length
}

function periodTotalsForMaterial(
  buckets: WaveRateRow[],
  windowStart: string,
  windowEnd: string,
  periodStart: string,
) {
  let receive = 0
  let adj = 0
  for (const b of buckets) {
    if (b.source_code === 'RECEIVE' && inClosedRange(b.week_start, windowStart, periodStart)) {
      receive += b.bucket_qty
    }
    if (b.source_code === 'MRP_ADJ' && inClosedRange(b.week_start, periodStart, windowEnd)) {
      adj += b.bucket_qty
    }
  }
  return receive + adj
}

type MaterialMeta = {
  material: string
  lv1: string
  lv2: string
  lv3: string
}

function lv1Label(v: string) {
  return v || '未分类'
}

export function buildWaveDashboard(
  rows: WaveRateRow[],
  filters: { startDate: string; endDate: string; organizationCode?: string },
) {
  const org = (filters.organizationCode || '').trim()
  const scoped = rows.filter((r) => {
    if (!r.planning_period_code || !r.material || !r.week_start) return false
    if (org && r.organization_code !== org) return false
    return true
  })

  const activeWindows = windowsIntersectingRange(filters.startDate, filters.endDate)
  const periodSet = new Set<string>()
  for (const r of scoped) {
    const ps = periodStartYmd(r.planning_period_code)
    if (!ps) continue
    const win = windowForPeriodStart(ps)
    if (!win || !activeWindows.some((w) => w.key === win.key)) continue
    periodSet.add(r.planning_period_code)
  }

  const periods = [...periodSet]
    .map((code) => ({ code, start: periodStartYmd(code)! }))
    .filter((p) => p.start)
    .sort((a, b) => cmpDate(a.start, b.start))

  const byWindow = new Map<string, typeof periods>()
  for (const p of periods) {
    const win = windowForPeriodStart(p.start)!
    const list = byWindow.get(win.key) || []
    list.push(p)
    byWindow.set(win.key, list)
  }
  for (const list of byWindow.values()) {
    list.sort((a, b) => cmpDate(a.start, b.start))
  }

  const byMaterial = new Map<string, WaveRateRow[]>()
  const metaByMaterial = new Map<string, MaterialMeta>()
  for (const r of scoped) {
    let list = byMaterial.get(r.material)
    if (!list) {
      list = []
      byMaterial.set(r.material, list)
      metaByMaterial.set(r.material, {
        material: r.material,
        lv1: lv1Label(r.material_category_lv1),
        lv2: r.material_category_lv2 || '未分类',
        lv3: r.material_category_lv3 || '未分类',
      })
    }
    list.push(r)
  }

  const materialVolByPeriod = new Map<string, Map<string, number>>()
  const materialTotalsByPeriod = new Map<string, Map<string, number>>()

  for (const [material, buckets] of byMaterial) {
    const volMap = new Map<string, number>()
    const totalMap = new Map<string, number>()
    for (const [winKey, plist] of byWindow) {
      const win = waveCalendarMonthWindow(`${winKey}-01`)!
      for (let i = 0; i < plist.length; i++) {
        const { code, start } = plist[i]
        const curTotal = periodTotalsForMaterial(buckets, win.start, win.end, start)
        totalMap.set(code, curTotal)
        if (i === 0) continue
        const prevCode = plist[i - 1].code
        const prevTotal = totalMap.get(prevCode) ?? 0
        if (prevTotal <= 0) continue
        volMap.set(code, (Math.abs(curTotal - prevTotal) / prevTotal) * 100)
      }
    }
    materialVolByPeriod.set(material, volMap)
    materialTotalsByPeriod.set(material, totalMap)
  }

  function hierarchicalLv1ForPeriod(periodCode: string): number | null {
    const lv3Groups = new Map<string, number[]>()
    for (const [material, meta] of metaByMaterial) {
      const vol = materialVolByPeriod.get(material)?.get(periodCode)
      if (vol == null) continue
      const key = `${meta.lv1}\0${meta.lv2}\0${meta.lv3}`
      const arr = lv3Groups.get(key) || []
      arr.push(vol)
      lv3Groups.set(key, arr)
    }
    const lv3Avgs = [...lv3Groups.entries()].map(([key, vols]) => {
      const [lv1, lv2, lv3] = key.split('\0')
      return { lv1, lv2, lv3, avg: mean(vols)! }
    })

    const lv2Groups = new Map<string, number[]>()
    for (const row of lv3Avgs) {
      const k = `${row.lv1}\0${row.lv2}`
      const arr = lv2Groups.get(k) || []
      arr.push(row.avg)
      lv2Groups.set(k, arr)
    }
    const lv2Avgs = [...lv2Groups.values()].map((vols) => mean(vols)!).filter((v) => v != null)
    return mean(lv2Avgs)
  }

  function lv2SeriesForPeriod(periodCode: string) {
    const byLv1 = new Map<string, number[]>()
    for (const [material, meta] of metaByMaterial) {
      const v = materialVolByPeriod.get(material)?.get(periodCode)
      if (v == null) continue
      const arr = byLv1.get(meta.lv1) || []
      arr.push(v)
      byLv1.set(meta.lv1, arr)
    }
    const out = new Map<string, number>()
    for (const [name, vols] of byLv1) {
      const a = mean(vols)
      if (a != null) out.set(name, a)
    }
    return out
  }

  const periodCodes = periods.map((p) => p.code)
  const lv1Data = periodCodes.map((code) => hierarchicalLv1ForPeriod(code))
  const lv2Names = [...new Set([...metaByMaterial.values()].map((m) => m.lv1))].sort((a, b) => a.localeCompare(b, 'zh-CN'))
  const lv2Series = lv2Names.map((name) => ({
    name,
    data: periodCodes.map((code) => {
      const map = lv2SeriesForPeriod(code)
      return map.get(name) ?? null
    }),
  }))

  const lastPeriod = periodCodes[periodCodes.length - 1]
  const kpi =
    lastPeriod != null ? hierarchicalLv1ForPeriod(lastPeriod) : mean(lv1Data.filter((v): v is number => v != null))
  const lastStart = lastPeriod ? periodStartYmd(lastPeriod) : null

  return {
    periods: periodCodes,
    lv1: lv1Data,
    lv2Series,
    lv2Count: lv2Names.length,
    kpi,
    meta: lastPeriod && lastStart ? `${lastPeriod} · ${lastStart} · 整体趋势` : '无期次',
    periodCount: periodCodes.length,
    empty: !periodCodes.length,
  }
}