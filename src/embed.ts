const EMBED_KEY = 'report-studio:embed'

const BOARD_PATH = /^\/(?:mps|material|process|operations(?:\/\d+)?)$/

export function isOperationsEntry(path: string) {
  return path === '/operations'
}

export function isBoardPath(path: string) {
  return BOARD_PATH.test(path)
}

export function isEmbedQuery(value: unknown) {
  return value === '1' || value === 'true'
}

export function markEmbedSession() {
  sessionStorage.setItem(EMBED_KEY, '1')
}

export function isEmbedSession() {
  return sessionStorage.getItem(EMBED_KEY) === '1'
}

/** 仅四个运营看板在 embed=1（或本会话已进入嵌入）时绕开演示登录 */
export function allowEmbedAccess(path: string, embedQuery: unknown) {
  if (path === '/') {
    if (isEmbedQuery(embedQuery)) {
      markEmbedSession()
      return true
    }
    return false
  }
  if (!isBoardPath(path) && !isOperationsEntry(path)) return false
  if (isEmbedQuery(embedQuery)) {
    markEmbedSession()
    return true
  }
  return isEmbedSession()
}

export function isEmbedView(path: string, embedQuery: unknown) {
  if (path === '/') return isEmbedQuery(embedQuery)
  if (!isBoardPath(path) && !isOperationsEntry(path)) return false
  return isEmbedQuery(embedQuery) || isEmbedSession()
}

/** 嵌入看板首屏绘制完成后通知宿主，供外层做淡入过渡 */
export function notifyEmbedReady(path: string, status: 'ready' | 'error' = 'ready') {
  if (window.parent === window) return
  window.parent.postMessage({ type: 'report-studio:embed-ready', path, status }, '*')
}
