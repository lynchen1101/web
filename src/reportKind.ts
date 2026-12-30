export interface ReportPresentation {
  id: number
  name: string
  kind?: string | null
  entryPath?: string | null
}

const boardPages: Record<string, string> = {
  运营一致性报表: '/operations/{id}',
  PR直接释放率: '/material-plan/pr',
  物料预测直接释放率: '/material-plan/forecast',
  叫料计划直接释放率: '/material-plan/call',
  急单数量: '/material-plan/urgent',
  物料计划波动率: '/material-plan/wave',
  物料需求满足率: '/material-plan/fulfill',
  物料承诺达成率: '/material-plan/commit',
  手工PR统计: '/material-plan/manual-rp',
  手工RP统计: '/material-plan/manual-rp',
  物料计划准确率: '/material-plan/mrp-accuracy',
  完工率看板: '/process?tab=completion',
  齐套运营看板: '/process?tab=kitting',
  加工计划变革进展看板: '/process?tab=change',
  在制工单执行监控: '/process?tab=wip',
  未完工工单分析看板: '/process?tab=unfinished',
}

export function isBoard(report: ReportPresentation) {
  if (report.kind === 'board') return true
  if (report.kind === 'sheet') return false
  return Boolean(boardPages[report.name]) || report.name.includes('运营一致性')
}

export function boardEntry(report: ReportPresentation) {
  if (!isBoard(report)) return null
  const canonical = boardPages[report.name]
  if (canonical) return canonical
  const stored = report.entryPath?.trim()
  if (stored) return stored
  return boardPages[report.name] ?? (report.name.includes('运营一致性') ? '/operations/{id}' : null)
}

export function boardHref(report: ReportPresentation) {
  const entry = boardEntry(report)
  if (!entry) return null
  const href = entry.replaceAll('{id}', String(report.id))
  if (href.startsWith('/yunying-visual.html')) {
    const id = new URL(href, location.origin).searchParams.get('id')
    return `/operations/${Number(id) || report.id}`
  }
  return href.replace(/^\/material-plan-ops\/index\.html/, '/material')
    .replace(/^\/process-plan\/index\.html/, '/process')
}