import type { MpsEntity } from './types'

export const ENTITY_OPTIONS: { value: MpsEntity; label: string }[] = [
  { value: 'cp', label: 'CP 整机' },
  { value: 'all', label: '全部料号' },
]

export const REASON_OPTIONS = [
  '需求变更-大货SKU调整',
  '需求变更-大货加减单',
  '执行异常-生产落产',
  '需求预测跨月后调整',
  '需求下调',
  '需求下调集中生产',
  '生产节奏超前',
  '物料提拉消化库存',
]

export const LINE_COLORS: Record<string, string> = {
  手持1组: '#1a3d7f',
  消费: '#d97706',
  未分类: '#6b7280',
  行业: '#4b6cb7',
  农机: '#b7791f',
  手持2组: '#2e7d6b',
  新形态: '#5b7c99',
}

export const PLAN_GRADE_COLOR: Record<string, { bg: string; color: string }> = {
  A: { bg: '#e8f6ee', color: '#1e7a4c' },
  B: { bg: '#e8f0fe', color: '#2563eb' },
  C: { bg: '#fff4e0', color: '#b7791f' },
  D: { bg: '#fdeee3', color: '#c2410c' },
  E: { bg: '#fdecea', color: '#c0392b' },
}

export function dateOfPeriod(period: string): string {
  const matched = period.match(/\d{4}-\d{2}-\d{2}/)
  return matched ? matched[0] : period
}
