import { parseNullableNumber } from './calc'
import type { MpsOperationValidityProjectApi } from './apiTypes'
import type { PlanMaterialRow } from './types'

const WEEK_KEYS = ['bk_qty_001', 'bk_qty_002', 'bk_qty_003', 'bk_qty_004'] as const

type ProjectRow = MpsOperationValidityProjectApi & Record<string, unknown>

export interface ValidityProjectView {
  code: string
  materialCount: number
  validity: number
  qtyDiff: string
  qtyDiffAmount: number
  mainTotal: number
  procTotal: number
  rhythmShift: string
  deviationType: string
  mainBars: [number, number, number, number]
  procBars: [number, number, number, number]
}

interface FigureGroup {
  key: string
  rows: MpsOperationValidityProjectApi[]
  weeks: number[]
  total: number
}

function pickScopeRows(rows: MpsOperationValidityProjectApi[], entity?: string) {
  const scopes = new Set(
    rows
      .map((row) => String(row.material_scope_type ?? '').trim().toUpperCase())
      .filter(Boolean),
  )
  if (!scopes.size) return rows
  const wanted = String(entity ?? '').trim().toUpperCase()
  let scope = ''
  if (wanted && scopes.has(wanted)) scope = wanted
  else if (scopes.has('ALL')) scope = 'ALL'
  else scope = Array.from(scopes)[0]
  return rows.filter((row) => String(row.material_scope_type ?? '').trim().toUpperCase() === scope)
}

function firstField(
  rows: MpsOperationValidityProjectApi[],
  key: keyof MpsOperationValidityProjectApi,
) {
  for (const row of rows) {
    const value = parseNullableNumber((row as ProjectRow)[key])
    if (value != null) return value
  }
  return null
}

function firstText(
  rows: MpsOperationValidityProjectApi[],
  key: keyof MpsOperationValidityProjectApi,
) {
  for (const row of rows) {
    const value = (row as ProjectRow)[key]
    if (value != null && String(value).trim() !== '') return String(value).trim()
  }
  return ''
}

function sumWeeks(rows: MpsOperationValidityProjectApi[]) {
  return WEEK_KEYS.map((key) =>
    rows.reduce(
      (sum, row) => sum + (parseNullableNumber((row as ProjectRow)[key]) ?? 0),
      0,
    ),
  )
}

function figureGroups(rows: MpsOperationValidityProjectApi[]) {
  const map = new Map<string, FigureGroup>()
  for (const row of rows) {
    const key = String(row.figure_code ?? '').trim().toUpperCase() || 'MAIN'
    let group = map.get(key)
    if (!group) {
      group = { key, rows: [], weeks: [], total: 0 }
      map.set(key, group)
    }
    group.rows.push(row)
  }
  for (const group of map.values()) {
    group.weeks = sumWeeks(group.rows)
    group.total = group.weeks.reduce((sum, value) => sum + value, 0)
  }
  return Array.from(map.values())
}

function resolveSeries(groups: FigureGroup[]) {
  if (!groups.length) return { main: [0, 0, 0, 0], proc: [0, 0, 0, 0] }
  if (groups.length === 1) {
    const only = groups[0]
    if (/PROC|PROCESS|加工|ADJ|MAKE/i.test(only.key)) {
      return { main: [0, 0, 0, 0], proc: only.weeks }
    }
    return { main: only.weeks, proc: [0, 0, 0, 0] }
  }
  const procByKey = groups.find((item) => /PROC|PROCESS|加工|ADJ|MAKE/i.test(item.key))
  const mainByKey = groups.find(
    (item) => item !== procByKey && /MAIN|MPS|主|PLAN/i.test(item.key),
  )
  if (procByKey) {
    return {
      main: (mainByKey ?? groups.find((item) => item !== procByKey))!.weeks,
      proc: procByKey.weeks,
    }
  }
  if (mainByKey) {
    return {
      main: mainByKey.weeks,
      proc: groups.find((item) => item !== mainByKey)!.weeks,
    }
  }
  const [first, second] = groups
  const storedDiff =
    firstField(second.rows, 'qty_diff_rate') ?? firstField(first.rows, 'qty_diff_rate')
  if (storedDiff != null && first.total > 0) {
    const ratioAB = ((second.total - first.total) / first.total) * 100
    if (
      Math.abs(ratioAB - storedDiff) < 0.05 ||
      Math.abs(ratioAB / 100 - storedDiff) < 0.05 ||
      Math.abs(ratioAB - storedDiff * 100) < 0.05
    ) {
      return { main: first.weeks, proc: second.weeks }
    }
  }
  if (storedDiff != null && second.total > 0) {
    const ratioBA = ((first.total - second.total) / second.total) * 100
    if (
      Math.abs(ratioBA - storedDiff) < 0.05 ||
      Math.abs(ratioBA / 100 - storedDiff) < 0.05 ||
      Math.abs(ratioBA - storedDiff * 100) < 0.05
    ) {
      return { main: second.weeks, proc: first.weeks }
    }
  }
  return { main: first.weeks, proc: second.weeks }
}

function calcProjectValidity(main: number[], proc: number[]) {
  const weights = [0.4, 0.3, 0.2, 0.1]
  let mainCum = 0
  let procCum = 0
  let weighted = 0
  for (let index = 0; index < 4; index += 1) {
    mainCum += main[index] ?? 0
    procCum += proc[index] ?? 0
    const max = Math.max(mainCum, procCum)
    const rate = max > 0 ? Math.min(mainCum, procCum) / max : 0
    weighted += rate * weights[index]
  }
  return weighted * 100
}

function calcRhythmShift(main: number[], proc: number[]) {
  const mainTotal = main.reduce((sum, value) => sum + value, 0)
  const procTotal = proc.reduce((sum, value) => sum + value, 0)
  if (mainTotal <= 0 || procTotal <= 0) return 0
  const deviation = main.reduce((sum, value, index) => {
    return sum + Math.abs(value / mainTotal - (proc[index] ?? 0) / procTotal)
  }, 0)
  return Math.round((deviation / 2) * 100)
}

function fmtSignedPct(value: number) {
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(1)}%`
}

/**
 * 计划有效性 - 三、单个项目看明细：
 * 项目级数据来自 themetis_data.mps_operation_validity_project，
 * 子型号明细复用 mps_operation_validity_data 解析后的物料行。
 */
export function buildValidityProjects(
  rows: MpsOperationValidityProjectApi[],
  materialRows: PlanMaterialRow[],
  entity?: string,
): ValidityProjectView[] {
  const scoped = pickScopeRows(rows ?? [], entity)
  const buckets = new Map<string, MpsOperationValidityProjectApi[]>()
  for (const row of scoped) {
    const code = String(row.project_code ?? '').trim()
    if (!code) continue
    const list = buckets.get(code) ?? []
    list.push(row)
    buckets.set(code, list)
  }

  return Array.from(buckets.entries())
    .map(([code, projectRows]) => {
      const groups = figureGroups(projectRows)
      const { main, proc } = resolveSeries(groups)
      const mainBars = main as [number, number, number, number]
      const procBars = proc as [number, number, number, number]
      const mainTotal = mainBars.reduce((sum, value) => sum + value, 0)
      const procTotal = procBars.reduce((sum, value) => sum + value, 0)

      const validityField = firstField(projectRows, 'validity_rate')
      const validity =
        validityField != null ? validityField : calcProjectValidity(mainBars, procBars)

      const qtyDiffField = firstField(projectRows, 'qty_diff_rate')
      const qtyDiffValue =
        qtyDiffField != null
          ? qtyDiffField
          : mainTotal > 0
            ? ((procTotal - mainTotal) / mainTotal) * 100
            : 0

      const deviationRateField = firstField(projectRows, 'deviation_rate')
      const rhythmShiftValue =
        deviationRateField != null ? deviationRateField : calcRhythmShift(mainBars, procBars)

      const materialCountField = firstField(projectRows, 'material_count')
      const materialCount =
        materialCountField != null
          ? Math.round(materialCountField)
          : materialRows.filter((row) => row.project === code).length

      return {
        code,
        materialCount,
        validity,
        qtyDiff: fmtSignedPct(qtyDiffValue),
        qtyDiffAmount: procTotal - mainTotal,
        mainTotal,
        procTotal,
        rhythmShift: `${Math.round(rhythmShiftValue)}%`,
        deviationType: firstText(projectRows, 'deviation_type') || '无数据',
        mainBars,
        procBars,
      }
    })
    .sort((a, b) => a.code.localeCompare(b.code))
}
