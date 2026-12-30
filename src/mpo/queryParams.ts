const DEFAULT_START = '2026-10-01'
const DEFAULT_END = '2026-12-09'

export function queryParamsFromSearch(search: string) {
  const q = new URLSearchParams(search)
  return {
    start_date: q.get('start_date') || DEFAULT_START,
    end_date: q.get('end_date') || DEFAULT_END,
    organization_code: q.get('organization_code') || '',
    planning_period_code: q.get('planning_period_code') || '',
  }
}