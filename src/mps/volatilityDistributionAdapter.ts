import { parseNumber } from './calc'
import type { MpsOperationAnalysisDataApi } from './apiTypes'
import type { DistributionBucket } from './types'

function sortValue(value: unknown) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : Number.MAX_SAFE_INTEGER
}

/**
 * 波动率分布：读取 themetis_data.mps_operation_analysis_data
 * analysis_type_code = VOLATILITY / analysis_object_code = VOLATILITY_DISTRIBUTION
 * indicator_item_qty 为区间物料数，indicator_item_ratio 为占比
 */
export function buildVolatilityDistribution(
  rows: MpsOperationAnalysisDataApi[],
): { distributionTotal: number; distribution: DistributionBucket[] } {
  const distribution = (rows ?? [])
    .filter(
      (row) =>
        !row.analysis_object_code || row.analysis_object_code === 'VOLATILITY_DISTRIBUTION',
    )
    .slice()
    .sort((a, b) => sortValue(a.indicator_item_sort) - sortValue(b.indicator_item_sort))
    .map((row) => ({
      label: String(row.indicator_item_name || row.indicator_item_code || ''),
      count: parseNumber(row.indicator_item_qty),
      ratio: parseNumber(row.indicator_item_ratio),
      color: '',
    }))
  const distributionTotal = distribution.reduce((sum, item) => sum + item.count, 0)
  return { distributionTotal, distribution }
}
