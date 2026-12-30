import { parseNullableNumber } from './calc'
import type { MpsOperationValidityDataApi } from './apiTypes'
import type { PlanMaterialRow } from './types'

const MAIN_WEEK_KEYS = ['bk_qty_001', 'bk_qty_002', 'bk_qty_003', 'bk_qty_004'] as const
const ALT_WEEK_KEYS = ['bk_qty_006', 'bk_qty_007', 'bk_qty_008', 'bk_qty_009'] as const
const CUMULATIVE_KEYS = [
  'cumulative_validity_rate_001',
  'cumulative_validity_rate_002',
  'cumulative_validity_rate_003',
  'cumulative_validity_rate_004',
] as const

type ValidityRow = MpsOperationValidityDataApi & Record<string, unknown>

interface FigureGroup {
  key: string
  rows: MpsOperationValidityDataApi[]
  weeks: number[]
  total: number
}

function pickScopeRows(rows: MpsOperationValidityDataApi[], entity?: string) {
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
  rows: MpsOperationValidityDataApi[],
  key: keyof MpsOperationValidityDataApi,
) {
  for (const row of rows) {
    const value = parseNullableNumber((row as ValidityRow)[key])
    if (value != null) return value
  }
  return null
}

function firstText(
  rows: MpsOperationValidityDataApi[],
  key: keyof MpsOperationValidityDataApi,
) {
  for (const row of rows) {
    const value = (row as ValidityRow)[key]
    if (value != null && String(value).trim() !== '') return String(value).trim()
  }
  return ''
}

function sumWeeks(rows: MpsOperationValidityDataApi[], keys: readonly string[]) {
  return keys.map((key) =>
    rows.reduce(
      (sum, row) => sum + (parseNullableNumber((row as ValidityRow)[key]) ?? 0),
      0,
    ),
  )
}

function hasAnyValue(rows: MpsOperationValidityDataApi[], keys: readonly string[]) {
  return rows.some((row) =>
    keys.some((key) => parseNullableNumber((row as ValidityRow)[key]) != null),
  )
}

function cumulativeValidityFromWeeks(main: number[], proc: number[]) {
  let mainCum = 0
  let procCum = 0
  return main.map((_, index) => {
    mainCum += main[index] ?? 0
    procCum += proc[index] ?? 0
    const max = Math.max(mainCum, procCum)
    if (max <= 0) return 0
    return Math.round((Math.min(mainCum, procCum) / max) * 100)
  })
}

function gradeOf(validity: number): PlanMaterialRow['grade'] {
  if (validity >= 90) return 'A'
  if (validity >= 70) return 'B'
  if (validity >= 50) return 'C'
  if (validity >= 30) return 'D'
  return 'E'
}

function deviationColorOf(type: string): PlanMaterialRow['deviationColor'] {
  switch (type) {
    case '完全对比':
    case '完全对齐':
      return 'green'
    case '节奏错位':
      return 'amber'
    case '加工超排':
      return 'red'
    case '加工欠排':
      return 'blue'
    case '无主计划支撑':
      return 'purple'
    case '加工未响应':
      return 'darkred'
    default:
      return 'gray'
  }
}

function figureGroups(rows: MpsOperationValidityDataApi[]) {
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
    group.weeks = sumWeeks(group.rows, MAIN_WEEK_KEYS)
    group.total = group.weeks.reduce((sum, value) => sum + value, 0)
  }
  return Array.from(map.values())
}

function resolveSeries(groups: FigureGroup[]) {
  if (!groups.length) {
    return { main: [0, 0, 0, 0], proc: [0, 0, 0, 0] }
  }
  if (groups.length === 1) {
    const only = groups[0]
    if (/PROC|PROCESS|加工|ADJ|MAKE/i.test(only.key)) {
      return { main: [0, 0, 0, 0], proc: only.weeks }
    }
    if (hasAnyValue(only.rows, ALT_WEEK_KEYS)) {
      return {
        main: only.weeks,
        proc: sumWeeks(only.rows, ALT_WEEK_KEYS),
      }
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
  const storedDiff = firstField(second.rows, 'qty_diff_rate') ?? firstField(first.rows, 'qty_diff_rate')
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

function formatQtyDiff(value: number) {
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(2)}%`
}

function numericId(rows: MpsOperationValidityDataApi[], fallback: number) {
  for (const row of rows) {
    const value = Number(row.id)
    if (Number.isFinite(value) && value > 0) return value
  }
  return fallback
}

/**
 * 计划有效性 - 四、物料明细：
 * 数据来自 themetis_data.mps_operation_validity_data
 * 直接使用表中预计算的有效性、累计有效性、量差、偏差类型、在制工单、加工调整等字段；
 * 主计划 / 加工计划周数量兼容 figure_code 分两行或 bk_qty_001~004 / 006~009 同一行存放。
 */
export function buildValidityMaterialRows(
  rows: MpsOperationValidityDataApi[],
  entity?: string,
): PlanMaterialRow[] {
  const scoped = pickScopeRows(rows ?? [], entity)
  const materialGroups = new Map<string, MpsOperationValidityDataApi[]>()
  for (const row of scoped) {
    const code = String(row.material ?? '').trim()
    if (!code) continue
    const list = materialGroups.get(code) ?? []
    list.push(row)
    materialGroups.set(code, list)
  }

  return Array.from(materialGroups.entries()).map(([code, materialRows], index) => {
    const groups = figureGroups(materialRows)
    const { main, proc } = resolveSeries(groups)
    const mainTotal = main.reduce((sum, value) => sum + value, 0)
    const procTotal = proc.reduce((sum, value) => sum + value, 0)

    const cumulativeField = CUMULATIVE_KEYS.map((key) => firstField(materialRows, key))
    const hasCumulativeField = cumulativeField.some((value) => value != null)
    const cumulative = (
      hasCumulativeField
        ? cumulativeField.map((value) => value ?? 0)
        : cumulativeValidityFromWeeks(main, proc)
    ) as [number, number, number, number]

    const validityField = firstField(materialRows, 'validity_rate')
    const validity =
      validityField != null
        ? validityField
        : cumulative[0] * 0.4 + cumulative[1] * 0.3 + cumulative[2] * 0.2 + cumulative[3] * 0.1
    const planQtyField = firstField(materialRows, 'plan_qty')
    const planQty = planQtyField ?? Math.max(mainTotal, procTotal)
    const qtyDiffField = firstField(materialRows, 'qty_diff_rate')
    const qtyDiffValue =
      qtyDiffField != null
        ? qtyDiffField
        : mainTotal > 0
          ? ((procTotal - mainTotal) / mainTotal) * 100
          : 0
    const deviation = firstText(materialRows, 'deviation_type') || '无数据'

    return {
      id: numericId(materialRows, index + 1),
      code,
      desc: firstText(materialRows, 'material_desc'),
      project: firstText(materialRows, 'project_code'),
      planner:
        firstText(materialRows, 'planner_name') || firstText(materialRows, 'planner_code'),
      planQty,
      grade: gradeOf(validity),
      validity,
      main: main as [number, number, number, number],
      proc: proc as [number, number, number, number],
      cumulative,
      qtyDiff: formatQtyDiff(qtyDiffValue),
      deviation,
      deviationColor: deviationColorOf(deviation),
      wip: firstField(materialRows, 'wip_order_qty') ?? 0,
      adjust: firstField(materialRows, 'process_adjust_qty') ?? 0,
      factory:
        firstText(materialRows, 'supply_unit_code') ||
        firstText(materialRows, 'supply_center_code'),
      hasVolume: planQty > 0 || mainTotal > 0 || procTotal > 0,
    }
  })
}
