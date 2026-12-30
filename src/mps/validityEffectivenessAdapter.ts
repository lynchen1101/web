import { fmtInt, round1 } from './calc'
import type { MpsApiKpi, MpsEffectivenessResponse } from './apiTypes'
import type { PlanMaterialRow } from './types'

const WEEK_LABELS = ['WK1', 'WK2', 'WK3', 'WK4']
const EFFECT_BUCKETS = [
  { label: '0-10%', grade: 'E' },
  { label: '10-20%', grade: 'E' },
  { label: '20-30%', grade: 'E' },
  { label: '30-40%', grade: 'D' },
  { label: '40-50%', grade: 'D' },
  { label: '50-60%', grade: 'C' },
  { label: '60-70%', grade: 'C' },
  { label: '70-80%', grade: 'B' },
  { label: '80-90%', grade: 'B' },
  { label: '90-100%', grade: 'A' },
]
const DEVIATION_TYPES = [
  { label: '完全对比', aliases: ['完全对比', '完全对齐'], color: '#1e9e5a' },
  { label: '节奏错位', aliases: ['节奏错位'], color: '#e6a23f' },
  { label: '加工超排', aliases: ['加工超排'], color: '#d9453f' },
  { label: '加工欠排', aliases: ['加工欠排'], color: '#2f6fed' },
  { label: '无主计划支撑', aliases: ['无主计划支撑'], color: '#8b5cf6' },
  { label: '加工未响应', aliases: ['加工未响应'], color: '#b91c1c' },
  { label: '无计划', aliases: ['无计划', '无数据', ''], color: '#9aa5b1' },
]

function pad2(value: number) {
  return String(value).padStart(2, '0')
}

function weekSubs(periodDate: string) {
  const matched = periodDate.match(/^(\d{4})-(\d{2})-(\d{2})/)
  const start = matched
    ? new Date(Number(matched[1]), Number(matched[2]) - 1, Number(matched[3]))
    : new Date()
  return [0, 1, 2, 3].map((index) => {
    const from = new Date(start)
    from.setDate(from.getDate() + index * 7)
    const to = new Date(from)
    to.setDate(to.getDate() + 6)
    return `${pad2(from.getMonth() + 1)}.${pad2(from.getDate())}-${pad2(to.getMonth() + 1)}.${pad2(to.getDate())}`
  })
}

function cumulative(values: number[]) {
  let total = 0
  return values.map((value) => {
    total += value
    return total
  })
}

function cumulativeValidityRates(mainCum: number[], procCum: number[]) {
  return mainCum.map((value, index) => {
    const proc = procCum[index] ?? 0
    const max = Math.max(value, proc)
    if (max <= 0) return 0
    return Math.min(value, proc) / max
  })
}

function uniqueCount(values: string[]) {
  return new Set(values.map((value) => value.trim()).filter(Boolean)).size
}

/**
 * 计划有效性顶部 KPI / 一、分周计划摆放对比 / 二、有效性分布与问题类型
 * 基于物料明细真实表数据（mps_operation_validity_data）在前端汇总计算，口径见文档第三个 sheet。
 */
export function buildValidityEffectiveness(
  rows: PlanMaterialRow[],
  periodDate: string,
): Pick<
  MpsEffectivenessResponse,
  'kpi' | 'weeklyCompare' | 'effectivenessDistribution' | 'deviationTypes'
> {
  const mainBars = [0, 1, 2, 3].map((index) =>
    rows.reduce((sum, row) => sum + (row.main[index] ?? 0), 0),
  )
  const procBars = [0, 1, 2, 3].map((index) =>
    rows.reduce((sum, row) => sum + (row.proc[index] ?? 0), 0),
  )
  const mainCum = cumulative(mainBars)
  const procCum = cumulative(procBars)
  const mainTotal = mainCum[3] ?? 0
  const procTotal = procCum[3] ?? 0

  // 顶部 1：物料加权有效性（合并口径）= (WK1累计 + WK2累计)×70% + WK3×20% + WK4×10%
  const validityRates = cumulativeValidityRates(mainCum, procCum)
  const weightedValidity =
    ((validityRates[0] ?? 0) + (validityRates[1] ?? 0)) * 0.7 +
    (validityRates[2] ?? 0) * 0.2 +
    (validityRates[3] ?? 0) * 0.1

  // 顶部 2：四周总量差异 = (加工 - 主计划) / 主计划
  const qtyDiff = mainTotal > 0 ? round1(((procTotal - mainTotal) / mainTotal) * 100) : 0
  const qtyDiffValue = `${qtyDiff > 0 ? '+' : ''}${qtyDiff.toFixed(1)}%`

  // 顶部 3：节奏偏移度 = ∑|主计划周占比 - 加工计划周占比| / 2
  const rhythmShift =
    mainTotal > 0 && procTotal > 0
      ? Math.round(
          (mainBars.reduce((sum, value, index) => {
            const mainShare = value / mainTotal
            const procShare = (procBars[index] ?? 0) / procTotal
            return sum + Math.abs(mainShare - procShare)
          }, 0) /
            2) *
            100,
        )
      : 0

  const volumeRows = rows.filter((row) => row.hasVolume)
  const reasonNeeded = volumeRows.filter((row) => row.validity < 50).length
  const projectCount = uniqueCount(rows.map((row) => row.project))
  const plannerCount = uniqueCount(rows.map((row) => row.planner))

  const kpi: MpsApiKpi[] = [
    {
      key: 'validity',
      tag: '合并权重 W1+W2 70 / W3 20 / W4 10',
      hint: 'W1、W2 合并成一段（累计到 WK2）占 70%，WK3 占 20%，WK4 占 10%；逐物料对比后按量加权',
      tone: 'up',
      label: '物料加权有效性（合并口径）',
      value: `${(weightedValidity * 100).toFixed(1)}%`,
    },
    {
      key: 'qtyDiff',
      hint: `主计划 ${fmtInt(mainTotal)} → 加工 ${fmtInt(procTotal)}`,
      tone: 'down',
      label: '四周总量差异',
      value: qtyDiffValue,
    },
    {
      key: 'rhythmShift',
      hint: '两版计划周占比分布的差异，0 = 节奏完全一致',
      tone: 'up',
      label: '节奏偏移度',
      value: `${rhythmShift}%`,
    },
    {
      key: 'reasonNeeded',
      tag: '有效性 < 50%',
      hint: `本视图 ${volumeRows.length} / ${rows.length} 个物料有量、覆盖 ${projectCount} 个项目、${plannerCount} 名计划员`,
      tone: 'up',
      label: '需追原因物料',
      value: `${reasonNeeded} 个`,
    },
  ]

  const effectivenessDistribution = EFFECT_BUCKETS.map((bucket) => ({
    label: bucket.label,
    count: 0,
    grade: bucket.grade,
  }))
  for (const row of volumeRows) {
    const index = Math.max(0, Math.min(9, Math.floor(row.validity / 10)))
    effectivenessDistribution[index].count += 1
  }

  const deviationCounts = new Map<string, number>()
  for (const row of rows) {
    const key = (row.deviation || '').trim()
    deviationCounts.set(key, (deviationCounts.get(key) ?? 0) + 1)
  }
  const usedKeys = new Set<string>()
  const deviationTypes = DEVIATION_TYPES.map((item) => {
    let count = 0
    for (const alias of item.aliases) {
      const value = deviationCounts.get(alias) ?? 0
      count += value
      if (value) usedKeys.add(alias)
    }
    return { label: item.label, value: count, color: item.color }
  })
  for (const [key, count] of deviationCounts) {
    if (usedKeys.has(key)) continue
    deviationTypes.push({ label: key || '无计划', value: count, color: '#9aa5b1' })
  }

  return {
    kpi,
    weeklyCompare: {
      weekLabels: WEEK_LABELS,
      weekSubs: weekSubs(periodDate),
      mainBars,
      procBars,
      mainCum,
      procCum,
    },
    effectivenessDistribution,
    deviationTypes,
  }
}
