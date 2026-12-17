import { api } from './api'
import { boardHref } from './reportKind'

export async function findOperationsPath() {
  try {
    const report = (await api.listReports()).find(item => boardHref(item)?.startsWith('/operations/'))
    return report ? boardHref(report)! : ''
  } catch {
    return ''
  }
}

export async function homePath() {
  return (await findOperationsPath()) || '/reports'
}
