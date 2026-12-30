import { parseNullableNumber, round2 } from './calc'
import type { MpsOperationVolatilityProjectApi } from './apiTypes'
import type { DetailRow, ProjectWeekPair, TopGroup, TopProject } from './types'

const WEEK_KEYS = ['bk_qty_001', 'bk_qty_002', 'bk_qty_003'] as const
const TOP_LIMIT = 5
const EXCLUDED_LINES = new Set(['', '未分类'])

type ProjectRow = MpsOperationVolatilityProjectApi & Record<string, unknown>

interface ProjectBucket {
  code: string
  current: MpsOperationVolatilityProjectApi[]
  previous: MpsOperationVolatilityProjectApi[]
  order: number
}

function pickScopeRows(rows: MpsOperationVolatilityProjectApi[], entity?: string) {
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

function pickText(
  rows: MpsOperationVolatilityProjectApi[],
  key: keyof MpsOperationVolatilityProjectApi,
) {
  for (const row of rows) {
    const value = (row as ProjectRow)[key]
    if (value != null && String(value).trim() !== '') return String(value).trim()
  }
  return ''
}

function pickMetaText(
  current: MpsOperationVolatilityProjectApi[],
  previous: MpsOperationVolatilityProjectApi[],
  key: keyof MpsOperationVolatilityProjectApi,
) {
  return pickText(current, key) || pickText(previous, key)
}

function sumWeeks(rows: MpsOperationVolatilityProjectApi[], count: number) {
  const result: number[] = []
  for (let index = 0; index < count; index += 1) {
    const key = WEEK_KEYS[index]
    result.push(
      rows.reduce(
        (sum, row) => sum + (parseNullableNumber((row as ProjectRow)[key]) ?? 0),
        0,
      ),
    )
  }
  return result
}

function sumField(
  rows: MpsOperationVolatilityProjectApi[],
  key: keyof MpsOperationVolatilityProjectApi,
) {
  let total = 0
  let found = false
  for (const row of rows) {
    const value = parseNullableNumber((row as ProjectRow)[key])
    if (value == null) continue
    total += value
    found = true
  }
  return found ? total : null
}

function weightedField(
  rows: MpsOperationVolatilityProjectApi[],
  valueKey: keyof MpsOperationVolatilityProjectApi,
  weightKey: keyof MpsOperationVolatilityProjectApi,
) {
  let weightTotal = 0
  let weightedTotal = 0
  let fallback: number | null = null
  for (const row of rows) {
    const value = parseNullableNumber((row as ProjectRow)[valueKey])
    if (value == null) continue
    if (fallback == null) fallback = value
    const weight = parseNullableNumber((row as ProjectRow)[weightKey])
    if (weight != null && weight > 0) {
      weightedTotal += value * weight
      weightTotal += weight
    }
  }
  return weightTotal > 0 ? weightedTotal / weightTotal : fallback
}

function numericId(rows: MpsOperationVolatilityProjectApi[], fallback: number) {
  for (const row of rows) {
    const value = Number(row.id)
    if (Number.isFinite(value) && value > 0) return value
  }
  return fallback
}

function formatStamp(value: string) {
  if (!value) return undefined
  const normalized = value.replace('T', ' ')
  return normalized.length >= 16 ? normalized.slice(0, 16) : normalized
}

function buildMaterialCounts(detailRows: DetailRow[]) {
  const counts = new Map<string, { materialCount: number; highVolCount: number }>()
  for (const row of detailRows) {
    const code = String(row.projectCode ?? '').trim()
    if (!code) continue
    const current3w = (row.current[0] ?? 0) + (row.current[1] ?? 0) + (row.current[2] ?? 0)
    const active = !row.excluded && current3w > 0
    const item = counts.get(code) ?? { materialCount: 0, highVolCount: 0 }
    if (active) item.materialCount += 1
    if (active && row.highVol) item.highVolCount += 1
    counts.set(code, item)
  }
  return counts
}

/**
 * 各产品线高波动项目 TOP5：
 * - 数据来自 themetis_data.mps_operation_volatility_project
 * - 高波动 / 物料数 由波动明细 mps_operation_volatility_data 按项目汇总
 * - 每个产品线按对整体影响降序取前 5 个项目；未分类产品线不展示
 */
export function buildVolatilityTopGroups(
  rows: MpsOperationVolatilityProjectApi[],
  detailRows: DetailRow[],
  entity?: string,
): TopGroup[] {
  const scoped = pickScopeRows(rows ?? [], entity)
  const buckets = new Map<string, ProjectBucket>()
  let order = 0
  for (const row of scoped) {
    const code = String(row.project_code ?? '').trim()
    if (!code) continue
    const figure = String(row.figure_code ?? '').trim().toUpperCase()
    let bucket = buckets.get(code)
    if (!bucket) {
      bucket = { code, current: [], previous: [], order: order++ }
      buckets.set(code, bucket)
    }
    if (figure === 'PREVIOUS') bucket.previous.push(row)
    else bucket.current.push(row)
  }

  const materialCounts = buildMaterialCounts(detailRows)

  const drafts = Array.from(buckets.values()).map((bucket) => {
    const currentWeeks = sumWeeks(bucket.current, 3)
    const previousWeeks = sumWeeks(bucket.previous, 3)
    const metricRows = bucket.current.length ? bucket.current : bucket.previous
    const currentTotal =
      sumField(metricRows, 'volatility_influence_qty') ??
      currentWeeks.reduce((sum, value) => sum + value, 0)
    const previousTotal =
      sumField(metricRows, 'volatility_influence_previous_qty') ??
      previousWeeks.reduce((sum, value) => sum + value, 0)
    const weightedVolatility =
      weightedField(metricRows, 'weighting_volatility_ratio', 'volatility_influence_qty') ?? 0
    const impact = sumField(metricRows, 'per_influence_degree') ?? 0
    const calcVolRatio =
      weightedField(metricRows, 'volatility_ratio', 'volatility_influence_previous_qty') ?? 0
    const reason = pickMetaText(bucket.current, bucket.previous, 'reason')
    const lastUpdate = pickMetaText(bucket.current, bucket.previous, 'last_update_date')
    const counts = materialCounts.get(bucket.code) ?? { materialCount: 0, highVolCount: 0 }
    const weeks = [0, 1, 2].map<ProjectWeekPair>((index) => ({
      current: currentWeeks[index] ?? 0,
      previous: previousWeeks[index] ?? 0,
    })) as [ProjectWeekPair, ProjectWeekPair, ProjectWeekPair]
    return {
      id: numericId(bucket.current, numericId(bucket.previous, bucket.order + 1)),
      code: bucket.code,
      productLine: pickMetaText(bucket.current, bucket.previous, 'product_line') || '未分类',
      planner:
        pickMetaText(bucket.current, bucket.previous, 'planner_name') ||
        pickMetaText(bucket.current, bucket.previous, 'planner_code'),
      highVolMaterials: counts.highVolCount,
      materialCount: counts.materialCount,
      weeks,
      currentTotal,
      previousTotal,
      weightedVolatility,
      impact,
      calcVolRatio,
      keyMaterial: pickMetaText(bucket.current, bucket.previous, 'influence_material'),
      reason,
      reasonAuthor: undefined,
      reasonAt: reason ? formatStamp(lastUpdate) : undefined,
    }
  })

  const grouped = new Map<string, TopProject[]>()
  for (const project of drafts) {
    const line = project.productLine.trim()
    if (EXCLUDED_LINES.has(line)) continue
    const list = grouped.get(line) ?? []
    list.push(project)
    grouped.set(line, list)
  }

  const groups: TopGroup[] = []
  for (const [productLine, projects] of grouped) {
    const sorted = projects
      .slice()
      .sort((a, b) => b.impact - a.impact || a.code.localeCompare(b.code))
    const topProjects = sorted.slice(0, TOP_LIMIT)
    const materialCount = topProjects.reduce((sum, item) => sum + item.materialCount, 0)
    const highVolCount = topProjects.reduce((sum, item) => sum + item.highVolMaterials, 0)
    const totalImpact = round2(topProjects.reduce((sum, item) => sum + item.impact, 0))
    groups.push({
      productLine,
      enteredProjects: topProjects.length,
      materialCount,
      highVolCount,
      totalImpact,
      allListed: sorted.length <= TOP_LIMIT,
      top5Impact: totalImpact,
      projects: topProjects,
    })
  }
  groups.sort((a, b) => b.totalImpact - a.totalImpact || a.productLine.localeCompare(b.productLine))
  return groups
}
