import type {
  DetailRow,
  DistributionBucket,
  KpiItem,
  ProductLineSummary,
  TopGroup,
} from './types'

export interface MpsApiKpi {
  key: string
  label: string
  value: string
  hint?: string
  tag?: string
  tone?: string
  delta?: string
  deltaTone?: string
}

export function toKpiItem(item: MpsApiKpi): KpiItem {
  return {
    key: item.key,
    label: item.label,
    value: item.value,
    hint: item.hint ?? '',
    tag: item.tag,
    tone: (item.tone as KpiItem['tone']) ?? 'primary',
    delta: item.delta,
    deltaTone: item.deltaTone as KpiItem['deltaTone'],
  }
}

export interface MpsBalanceProjectApi {
  project: string
  planner: string
  codeCount: number
  total4w: number
  weeks: number[]
  peakShare: number
  peakRatio: number | null
  emptyWeeks: number
  balanceRate: number
  grade: string
}

export interface MpsBalanceResponse {
  id: number
  entity: string
  periodDate: string
  periodLabel: string
  updatedAt: string
  kpi: MpsApiKpi[]
  weeklyDistribution: { label: string; value: number; share: number; color?: string }[]
  monthlyTable: { month: string; value: number; share: number }[]
  monthlyTotal: { value: number; share: number }
  ratingDistribution: { label: string; value: number; color?: string }[]
  projectRows: MpsBalanceProjectApi[]
}

export interface MpsOperationAnalysisDataApi {
  indicator_item_sort?: number | string | null
  analysis_object_code?: string | null
  analysis_object_name?: string | null
  indicator_item_code?: string | null
  indicator_item_name?: string | null
  indicator_item_qty?: number | string | null
  indicator_item_ratio?: number | string | null
  period_start_date?: string | null
  last_update_date?: string | null
}

export interface MpsOperationBalanceProjectApi {
  project_code?: string | null
  planner_code?: string | null
  planner_name?: string | null
  material_count?: number | string | null
  total_w4?: number | string | null
  w1?: number | string | null
  w2?: number | string | null
  w3?: number | string | null
  w4?: number | string | null
  peak_share?: number | string | null
  peak_ratio?: number | string | null
  empty_weeks?: number | string | null
  balance_rate?: number | string | null
  grade?: string | null
  last_update_date?: string | null
}

export interface MpsOperationVolatilityDataApi {
  id?: number | string | null
  workbench_code?: string | null
  planning_period_type_code?: string | null
  planning_period_code?: string | null
  period_start_date?: string | null
  figure_code?: string | null
  material_scope_type?: string | null
  material?: string | null
  supply_unit_code?: string | null
  supply_center_code?: string | null
  product_line?: string | null
  project_code?: string | null
  planner_code?: string | null
  planner_name?: string | null
  bk_qty_001?: number | string | null
  bk_qty_002?: number | string | null
  bk_qty_003?: number | string | null
  bk_qty_004?: number | string | null
  bk_qty_005?: number | string | null
  bk_qty_006?: number | string | null
  bk_qty_007?: number | string | null
  bk_qty_008?: number | string | null
  bk_qty_009?: number | string | null
  bk_qty_010?: number | string | null
  weighting_volatility_ratio?: number | string | null
  volatility_influence_qty?: number | string | null
  volatility_influence_previous_qty?: number | string | null
  volatility_influence_degree?: number | string | null
  all_material_qty?: number | string | null
  per_influence_degree?: number | string | null
  gap_qty?: number | string | null
  volatility_ratio?: number | string | null
  reason?: string | null
  remarks?: string | null
  last_update_date?: string | null
}

export interface MpsOperationVolatilityProjectApi {
  id?: number | string | null
  workbench_code?: string | null
  planning_period_type_code?: string | null
  planning_period_code?: string | null
  period_start_date?: string | null
  figure_code?: string | null
  material_scope_type?: string | null
  product_line?: string | null
  project_code?: string | null
  planner_code?: string | null
  planner_name?: string | null
  bk_qty_001?: number | string | null
  bk_qty_002?: number | string | null
  bk_qty_003?: number | string | null
  bk_qty_004?: number | string | null
  bk_qty_005?: number | string | null
  bk_qty_006?: number | string | null
  bk_qty_007?: number | string | null
  bk_qty_008?: number | string | null
  bk_qty_009?: number | string | null
  bk_qty_010?: number | string | null
  influence_material?: string | null
  weighting_volatility_ratio?: number | string | null
  volatility_influence_qty?: number | string | null
  volatility_influence_previous_qty?: number | string | null
  volatility_influence_degree?: number | string | null
  all_material_qty?: number | string | null
  per_influence_degree?: number | string | null
  gap_qty?: number | string | null
  volatility_ratio?: number | string | null
  reason?: string | null
  remarks?: string | null
  last_update_date?: string | null
}

export interface MpsOperationVolatilityProductLineApi {
  id?: number | string | null
  workbench_code?: string | null
  planning_period_type_code?: string | null
  planning_period_code?: string | null
  period_start_date?: string | null
  figure_code?: string | null
  material_scope_type?: string | null
  product_line?: string | null
  bk_qty_001?: number | string | null
  bk_qty_002?: number | string | null
  bk_qty_003?: number | string | null
  bk_qty_004?: number | string | null
  bk_qty_005?: number | string | null
  bk_qty_006?: number | string | null
  bk_qty_007?: number | string | null
  bk_qty_008?: number | string | null
  bk_qty_009?: number | string | null
  bk_qty_010?: number | string | null
  material_count?: number | string | null
  weighting_volatility_ratio?: number | string | null
  volatility_influence_qty?: number | string | null
  volatility_influence_previous_qty?: number | string | null
  volatility_influence_degree?: number | string | null
  all_material_qty?: number | string | null
  per_influence_degree?: number | string | null
  last_update_date?: string | null
}

export interface MpsOperationValidityDataApi {
  id?: number | string | null
  workbench_code?: string | null
  planning_period_type_code?: string | null
  planning_period_code?: string | null
  period_start_date?: string | null
  figure_code?: string | null
  material_scope_type?: string | null
  material?: string | null
  material_desc?: string | null
  supply_unit_code?: string | null
  supply_center_code?: string | null
  product_line?: string | null
  project_code?: string | null
  planner_code?: string | null
  planner_name?: string | null
  bk_qty_001?: number | string | null
  bk_qty_002?: number | string | null
  bk_qty_003?: number | string | null
  bk_qty_004?: number | string | null
  bk_qty_005?: number | string | null
  bk_qty_006?: number | string | null
  bk_qty_007?: number | string | null
  bk_qty_008?: number | string | null
  bk_qty_009?: number | string | null
  bk_qty_010?: number | string | null
  plan_qty?: number | string | null
  validity_rate?: number | string | null
  cumulative_validity_rate_001?: number | string | null
  cumulative_validity_rate_002?: number | string | null
  cumulative_validity_rate_003?: number | string | null
  cumulative_validity_rate_004?: number | string | null
  qty_diff_rate?: number | string | null
  deviation_type?: string | null
  wip_order_qty?: number | string | null
  process_adjust_qty?: number | string | null
  last_update_date?: string | null
}

export interface MpsOperationValidityProjectApi {
  id?: number | string | null
  workbench_code?: string | null
  planning_period_type_code?: string | null
  planning_period_code?: string | null
  period_start_date?: string | null
  figure_code?: string | null
  material_scope_type?: string | null
  product_line?: string | null
  project_code?: string | null
  planner_code?: string | null
  planner_name?: string | null
  bk_qty_001?: number | string | null
  bk_qty_002?: number | string | null
  bk_qty_003?: number | string | null
  bk_qty_004?: number | string | null
  bk_qty_005?: number | string | null
  bk_qty_006?: number | string | null
  bk_qty_007?: number | string | null
  bk_qty_008?: number | string | null
  bk_qty_009?: number | string | null
  bk_qty_010?: number | string | null
  material_count?: number | string | null
  validity_rate?: number | string | null
  qty_diff_rate?: number | string | null
  deviation_rate?: number | string | null
  deviation_type?: string | null
  plan_qty_rate_001?: number | string | null
  plan_qty_rate_002?: number | string | null
  plan_qty_rate_003?: number | string | null
  plan_qty_rate_004?: number | string | null
  last_update_date?: string | null
}

export interface MpsEffectivenessResponse {
  id: number
  entity: string
  periodDate: string
  periodLabel: string
  updatedAt: string
  meta: {
    period?: string
    window?: string
    materials?: number
    projects?: number
    planners?: number
    source?: string
    generatedAt?: string
  }
  kpi: MpsApiKpi[]
  weeklyCompare: {
    weekLabels: string[]
    weekSubs: string[]
    mainBars: number[]
    procBars: number[]
    mainCum: number[]
    procCum: number[]
  }
  effectivenessDistribution: { label: string; count: number; grade: string; color?: string }[]
  deviationTypes: { label: string; value: number; color?: string }[]
  projects: {
    code: string
    materialCount: number
    validity: number
    qtyDiff: number
    qtyDiffAmount: number
    mainTotal: number
    procTotal: number
    rhythmShift: number
    deviationType: string
    mainBars: number[]
    procBars: number[]
  }[]
  projectMaterials: Record<string, MpsEffectivenessMaterialApi[]>
  materialRows: MpsEffectivenessMaterialApi[]
}

export interface MpsEffectivenessMaterialApi {
  id: number
  code: string
  desc: string
  project: string
  planner: string
  planQty: number
  grade: string
  validity: number
  main: number[]
  proc: number[]
  cumulative: number[]
  qtyDiff: number
  deviation: string
  deviationColor: string
  wip: number
  adjust: number
  factory: string
  hasVolume: boolean
}

export interface MpsPeriodOption {
  scope: string
  periodDate: string
  periodLabel: string
}
