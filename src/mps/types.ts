export type MpsEntity = 'cp' | 'all'

export type DeltaTone = 'up' | 'neutral' | 'good'

export interface KpiItem {
  key: string
  label: string
  value: string
  hint: string
  tag?: string
  tone: 'up' | 'primary' | 'down'
  delta?: string
  deltaTone?: DeltaTone
}

export interface DistributionBucket {
  label: string
  count: number
  ratio: number
  color: string
}

export interface ProductLineSummary {
  name: string
  weightedVolatility: number
  calcGap: number
  calcVolRatio: number
  demand3w: number
  demandShare: number
  materialCount: number
  contribution: number
}

export interface ProjectWeekPair {
  current: number
  previous: number
}

export interface TopProject {
  id: number
  code: string
  productLine: string
  planner: string
  highVolMaterials: number
  materialCount: number
  weeks: [ProjectWeekPair, ProjectWeekPair, ProjectWeekPair]
  currentTotal: number
  previousTotal: number
  weightedVolatility: number
  impact: number
  calcVolRatio: number
  keyMaterial: string
  reason: string
  reasonAuthor?: string
  reasonAt?: string
}

export interface TopGroup {
  productLine: string
  enteredProjects: number
  materialCount: number
  highVolCount: number
  totalImpact: number
  allListed: boolean
  top5Impact?: number
  projects: TopProject[]
}

export interface DetailRow {
  id: number
  code: string
  name: string
  version: string
  productLine: string
  projectCode: string
  planner: string
  current: [number, number, number, number]
  previous: [number, number, number, number]
  totalCurrent: number
  totalPrevious: number
  volatility: number
  impact: number
  calcVolRatio: number
  calcGap: number
  reason: string
  reasonAuthor?: string
  reasonAt?: string
  note: string
  highVol: boolean
  /** 新品无上期基线时不计入波动率与影响度 */
  excluded?: boolean
}

export interface MpsDataset {
  kpis: KpiItem[]
  distributionTotal: number
  distribution: DistributionBucket[]
  distributionNote: string
  productLines: ProductLineSummary[]
  topGroups: TopGroup[]
  detailRows: DetailRow[]
  updatedAt: string
}

export interface PlanMaterialRow {
  id: number
  code: string
  desc: string
  project: string
  planner: string
  planQty: number
  grade: 'A' | 'B' | 'C' | 'D' | 'E'
  validity: number
  main: [number, number, number, number]
  proc: [number, number, number, number]
  cumulative: [number, number, number, number]
  qtyDiff: string
  deviation: string
  deviationColor: 'green' | 'amber' | 'red' | 'blue' | 'purple' | 'darkred' | 'gray'
  wip: number
  adjust: number
  factory: string
  hasVolume: boolean
}
