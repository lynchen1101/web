import { api } from '../api'
import type {
  MpsEffectivenessResponse,
  MpsOperationAnalysisDataApi,
  MpsOperationBalanceProjectApi,
  MpsOperationVolatilityDataApi,
  MpsOperationVolatilityProjectApi,
  MpsOperationValidityDataApi,
  MpsOperationVolatilityProductLineApi,
  MpsPeriodOption,
} from './apiTypes'

export const MPS_DATASETS = {
  balanceAnalysisData: 'mps_operation_analysis_data',
  balanceProject: 'mps_operation_balance_project',
  volatilityDetail: 'mps_operation_volatility_data',
  volatilityDetailEdit: 'mps_operation_volatility_data_edit',
  volatilityProject: 'mps_operation_volatility_project',
  volatilityProjectEdit: 'mps_operation_volatility_project_edit',
  volatilityProductLine: 'mps_operation_volatility_product_line',
  volatilityAnalysisData: 'mps_operation_volatility_analysis_data',
  volatilityPeriods: 'mps_operation_volatility_data_periods',
  validityData: 'mps_operation_validity_data',
  validityPeriods: 'mps_operation_validity_data_periods',
  effectiveness: 'mps_plan_effectiveness',
  periodOptions: 'mps_period_options',
} as const

let datasetIds: Promise<Map<string, number>> | null = null

async function resolveDatasetId(name: string): Promise<number> {
  if (!datasetIds) {
    datasetIds = api.listDatasets()
      .then((datasets) => new Map(datasets.map((dataset) => [dataset.name, dataset.id])))
      .catch((error) => {
        datasetIds = null
        throw error
      })
  }
  const ids = await datasetIds
  const id = ids.get(name)
  if (id == null) {
    throw new Error(`未找到 MPS 数据集：${name}`)
  }
  return id
}

function reviveJson(value: unknown): unknown {
  if (typeof value !== 'string') return value
  const text = value.trim()
  if (!text.startsWith('{') && !text.startsWith('[')) return value
  try {
    return JSON.parse(text) as unknown
  } catch {
    return value
  }
}

function reviveRow<T>(row: Record<string, unknown>): T {
  const next: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(row)) next[key] = reviveJson(value)
  return next as T
}

async function runMps<T>(name: string, params?: Record<string, string>, body?: Record<string, string | null>): Promise<T> {
  const id = await resolveDatasetId(name)
  const result = await api.runDataset(id, params, body)
  const row = result.rows[0]
  if (!row) {
    throw new Error('MPS 数据集没有返回数据')
  }
  return reviveRow<T>(row)
}

async function runMpsRows<T>(name: string, params?: Record<string, string>): Promise<T[]> {
  const id = await resolveDatasetId(name)
  const result = await api.runDataset(id, params)
  return (result.rows ?? []).map((row) => reviveRow<T>(row))
}

export async function fetchVolatilityDetail(
  entity: string,
  period: string,
): Promise<MpsOperationVolatilityDataApi[]> {
  return runMpsRows<MpsOperationVolatilityDataApi>(MPS_DATASETS.volatilityDetail, { entity, period })
}

export async function saveVolatilityDetailEdit(input: {
  entity: string
  periodDate: string
  targetCode: string
  reason: string | null
  note: string | null
}): Promise<void> {
  await runMps(MPS_DATASETS.volatilityDetailEdit, undefined, {
    action: 'save',
    entity: input.entity,
    periodDate: input.periodDate,
    targetCode: input.targetCode,
    reason: input.reason,
    note: input.note,
  })
}

export async function fetchVolatilityProjects(
  entity: string,
  period: string,
): Promise<MpsOperationVolatilityProjectApi[]> {
  return runMpsRows<MpsOperationVolatilityProjectApi>(MPS_DATASETS.volatilityProject, {
    entity,
    period,
  })
}

export async function saveVolatilityProjectEdit(input: {
  entity: string
  periodDate: string
  targetCode: string
  reason: string | null
}): Promise<void> {
  await runMps(MPS_DATASETS.volatilityProjectEdit, undefined, {
    action: 'save',
    entity: input.entity,
    periodDate: input.periodDate,
    targetCode: input.targetCode,
    reason: input.reason,
  })
}

export async function fetchVolatilityProductLines(
  entity: string,
  period: string,
): Promise<MpsOperationVolatilityProductLineApi[]> {
  return runMpsRows<MpsOperationVolatilityProductLineApi>(MPS_DATASETS.volatilityProductLine, {
    entity,
    period,
  })
}

export async function fetchVolatilityAnalysisData(
  entity: string,
  period: string,
): Promise<MpsOperationAnalysisDataApi[]> {
  return runMpsRows<MpsOperationAnalysisDataApi>(MPS_DATASETS.volatilityAnalysisData, {
    entity,
    period,
  })
}

export async function fetchVolatilityPeriodOptions(): Promise<MpsPeriodOption[]> {
  const id = await resolveDatasetId(MPS_DATASETS.volatilityPeriods)
  const result = await api.runDataset(id, {})
  const dates = new Set<string>()
  for (const row of result.rows ?? []) {
    const date = String(row.period_date ?? '').slice(0, 10)
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) dates.add(date)
  }
  return Array.from(dates).map((date) => {
    const [, month, day] = date.split('-')
    return {
      scope: 'volatility',
      periodDate: date,
      periodLabel: `${date}（WK1 ${month}/${day}）`,
    }
  })
}

export async function fetchPeriodOptions(entity: string): Promise<MpsPeriodOption[]> {
  const id = await resolveDatasetId(MPS_DATASETS.periodOptions)
  const result = await api.runDataset(id, { entity })
  return (result.rows ?? []).map((row) => reviveRow<MpsPeriodOption>(row))
}

export async function fetchBalanceAnalysisData(entity: string, period: string): Promise<MpsOperationAnalysisDataApi[]> {
  return runMpsRows<MpsOperationAnalysisDataApi>(MPS_DATASETS.balanceAnalysisData, { entity, period })
}

export async function fetchBalanceProjects(entity: string, period: string): Promise<MpsOperationBalanceProjectApi[]> {
  return runMpsRows<MpsOperationBalanceProjectApi>(MPS_DATASETS.balanceProject, { entity, period })
}

export async function fetchBalancePeriodOptions(entity: string): Promise<MpsPeriodOption[]> {
  const rows = await runMpsRows<MpsOperationAnalysisDataApi>(MPS_DATASETS.balanceAnalysisData, { entity })
  const dates = new Set<string>()
  for (const row of rows) {
    const date = String(row.period_start_date || '').slice(0, 10)
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) dates.add(date)
  }
  return Array.from(dates).map((date) => ({
    scope: 'balance',
    periodDate: date,
    periodLabel: `${date}（WK1 ${date.slice(5, 7)}/${date.slice(8, 10)}）`,
  }))
}

export async function fetchPlanEffectiveness(entity: string, period: string): Promise<MpsEffectivenessResponse> {
  return runMps<MpsEffectivenessResponse>(MPS_DATASETS.effectiveness, { entity, period })
}

export async function fetchValidityData(
  entity: string,
  period: string,
): Promise<MpsOperationValidityDataApi[]> {
  return runMpsRows<MpsOperationValidityDataApi>(MPS_DATASETS.validityData, { entity, period })
}

export async function fetchValidityPeriodOptions(): Promise<MpsPeriodOption[]> {
  const id = await resolveDatasetId(MPS_DATASETS.validityPeriods)
  const result = await api.runDataset(id, {})
  const dates = new Set<string>()
  for (const row of result.rows ?? []) {
    const date = String(row.period_date ?? '').slice(0, 10)
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) dates.add(date)
  }
  return Array.from(dates).map((date) => {
    const matched = date.match(/^(\d{4})-(\d{2})-(\d{2})/)
    const start = matched
      ? new Date(Number(matched[1]), Number(matched[2]) - 1, Number(matched[3]))
      : new Date(date)
    const end = new Date(start)
    end.setDate(end.getDate() + 27)
    const pad = (value: number) => String(value).padStart(2, '0')
    const startLabel = `${pad(start.getMonth() + 1)}.${pad(start.getDate())}`
    const endLabel = `${pad(end.getMonth() + 1)}.${pad(end.getDate())}`
    return {
      scope: 'validity',
      periodDate: date,
      periodLabel: `${date}（${startLabel}~${endLabel}）`,
    }
  })
}
