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

export interface MpsVolatilityResponse {
  id: number
  entity: string
  periodDate: string
  periodLabel: string
  updatedAt: string
  dataSource?: string | null
  generatedAt?: string | null
  kpi: MpsApiKpi[]
  distributionTotal: number
  distribution: DistributionBucket[]
  productLines: ProductLineSummary[]
  topGroups: TopGroup[]
  detailRows: DetailRow[]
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

export interface MpsTrendResponse {
  id: number
  entity: string
  rangeStartDate: string
  rangeEndDate: string
  rangeStartLabel: string
  rangeEndLabel: string
  updatedAt: string
  kpi: MpsApiKpi[]
  periods: string[]
  periodLabels: string[]
  volatilityTrend: { all: number[]; cp: number[] }
  volatilityDetail: {
    period: string
    materials: number
    total3w: number
    allVol: number
    allDiff: number | null
    cpVol: number
    cpDiff: number | null
    under10: number
    ge90: number
  }[]
  distributionPeriods: { code: string; shares: number[]; color: string }[]
  distributionWeeks: string[]
  balanceTrend: { all: number[]; cp: number[] }
  balanceDetail: {
    period: string
    range: string
    total4w: number
    allBalance: number
    cpBalance: number
    peakRatio: number | null
    cpWeighted: number
    cpQualified: number
  }[]
  productLineSeries: { name: string; color: string; dashed?: boolean; values: number[] }[]
  firstMonthRows: {
    period: string
    added: number
    count: number
    share: number
    topPlanner: string
    maxSingle: number
  }[]
  plannerMatrix: { planner: string; values: (number | null)[] }[]
  projectContributions: { project: string; values: (number | null)[]; total: number }[]
}

export interface MpsAdjustResponse {
  id: number
  entity: string
  periodDate: string
  periodLabel: string
  updatedAt: string
  kpi: MpsApiKpi[]
  trend: { labels: string[]; cp: number[]; all: number[] }
  inconsistency: { labels: string[]; totals: number[]; timeshift: number[]; rates: number[] }
  lineSummary: { name: string; total: number; adjusted: number; ratio: number }[]
  projectSummary: { project: string; planner: string; total: number; adjusted: number; ratio: number }[]
  crossSummary: {
    involvedMaterials: number
    detailRecords: number
    increase: number
    decrease: number
    net: number
    exactHedge: number
    exactTotal: number
  }
  crossMaterials: {
    id: number
    code: string
    desc: string
    project: string
    factories: string
    increase: number
    decrease: number
  }[]
  crossDetails: {
    id: number
    code: string
    factoryCode: string
    factoryName: string
    desc: string
    project: string
    previous: number
    current: number
    change: number
    direction: string
  }[]
  skuRows: {
    id: number
    code: string
    factory: string
    factoryName: string
    desc: string
    project: string
    productLine: string
    planner: string
    changedDays: number
    suggested: number
    adjusted: number
    diff: number
    involved: number
  }[]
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

export interface MpsReasonEditRecord {
  scopeType: string
  entity: string
  periodDate: string
  targetCode: string
  reason: string | null
  note: string | null
  editedBy: string | null
  editedAt: string | null
}

export interface MpsPeriodOption {
  scope: string
  periodDate: string
  periodLabel: string
}
