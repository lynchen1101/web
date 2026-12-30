import type { ECharts } from 'echarts'

export const MPO_VISIBLE_BAR_ROWS = 10
export const MPO_BAR_ROW_HEIGHT = 36

/** 条形图内容区高度（ECharts 容器） */
export function mpoBarChartInnerHeight(rowCount: number) {
  return Math.max(rowCount, 1) * MPO_BAR_ROW_HEIGHT + 24
}

/** 首屏可视高度（约 10 条） */
export function mpoBarChartViewportHeight(extraTop = 0) {
  return MPO_VISIBLE_BAR_ROWS * MPO_BAR_ROW_HEIGHT + 28 + extraTop
}

/** 满足率左侧表头占用（与 tbody 行高 36px 配套） */
export const MPO_FULFILL_TABLE_HEAD = 37

/** 将 WheelEvent 统一为像素增量（避免 deltaMode 导致一次跳多行） */
export function mpoScrollWheelDeltaPx(e: WheelEvent, pageHeight = 480) {
  let dy = e.deltaY
  if (e.deltaMode === WheelEvent.DOM_DELTA_LINE) dy *= 16
  else if (e.deltaMode === WheelEvent.DOM_DELTA_PAGE) dy *= pageHeight
  return dy
}

type WheelController = {
  addDelta: (dy: number) => void
  syncFromElement: () => void
  destroy: () => void
}

const wheelControllers = new WeakMap<HTMLElement, WheelController>()

function getWheelController(scrollEl: HTMLElement): WheelController {
  let ctrl = wheelControllers.get(scrollEl)
  if (ctrl) return ctrl

  let target = scrollEl.scrollTop
  let rafId = 0

  const maxScroll = () => Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight)

  const clampTarget = () => {
    target = Math.max(0, Math.min(maxScroll(), target))
  }

  const step = () => {
    const cur = scrollEl.scrollTop
    const diff = target - cur
    if (Math.abs(diff) < 0.8) {
      scrollEl.scrollTop = target
      rafId = 0
      return
    }
    scrollEl.scrollTop = cur + diff * 0.28
    rafId = requestAnimationFrame(step)
  }

  const schedule = () => {
    if (!rafId) rafId = requestAnimationFrame(step)
  }

  const onScroll = () => {
    if (!rafId) target = scrollEl.scrollTop
  }

  ctrl = {
    addDelta(dy: number) {
      if (maxScroll() <= 0) return
      if (!rafId) target = scrollEl.scrollTop
      target += dy
      clampTarget()
      schedule()
    },
    syncFromElement() {
      target = scrollEl.scrollTop
    },
    destroy() {
      scrollEl.removeEventListener('scroll', onScroll)
      if (rafId) cancelAnimationFrame(rafId)
      rafId = 0
      wheelControllers.delete(scrollEl)
    },
  }

  scrollEl.addEventListener('scroll', onScroll, { passive: true })
  wheelControllers.set(scrollEl, ctrl)
  return ctrl
}

/** 滚轮驱动滚动（带短缓动）；返回是否已消费事件 */
export function mpoApplyWheelToScroll(scrollEl: HTMLElement, e: WheelEvent) {
  if (scrollEl.scrollHeight <= scrollEl.clientHeight) return false
  const dy = mpoScrollWheelDeltaPx(e, scrollEl.clientHeight)
  getWheelController(scrollEl).addDelta(dy)
  e.preventDefault()
  e.stopPropagation()
  return true
}

function bindScrollElWheel(scrollEl: HTMLElement) {
  const onWheel = (e: WheelEvent) => {
    if (!scrollEl.contains(e.target as Node)) return
    mpoApplyWheelToScroll(scrollEl, e)
  }
  // capture：先于 ECharts 消费滚轮，避免同一滚一下滚动两次（跳多行）
  scrollEl.addEventListener('wheel', onWheel, { passive: false, capture: true })
  return () => scrollEl.removeEventListener('wheel', onWheel, true)
}

export function applyMpoBarChartScroll(opts: {
  scrollEl: HTMLElement | null
  innerEl: HTMLElement | null
  wrapEl: HTMLElement | null
  rowCount: number
  viewportExtra?: number
  innerFullHeight?: number
  prevCleanup?: (() => void) | null
}): { scrollable: boolean; cleanup: (() => void) | null } {
  const { scrollEl, innerEl, wrapEl, rowCount, viewportExtra = 0 } = opts
  opts.prevCleanup?.()
  let cleanup: (() => void) | null = null

  const scrollable = rowCount > MPO_VISIBLE_BAR_ROWS
  const viewportH = mpoBarChartViewportHeight(viewportExtra)
  const fullH = opts.innerFullHeight ?? mpoBarChartInnerHeight(rowCount)

  if (scrollEl) {
    scrollEl.style.overflowY = scrollable ? 'auto' : 'hidden'
    scrollEl.style.maxHeight = scrollable ? `${viewportH}px` : ''
    scrollEl.scrollTop = 0
    getWheelController(scrollEl).syncFromElement()
  }
  if (innerEl) innerEl.style.height = scrollable ? `${fullH}px` : ''
  if (wrapEl) {
    wrapEl.style.minHeight = scrollable ? `${viewportH}px` : ''
    wrapEl.classList.toggle('chart-wrap--bar-scroll', scrollable)
  }

  if (scrollable && scrollEl) {
    cleanup = bindScrollElWheel(scrollEl)
  }

  return { scrollable, cleanup }
}

/** @deprecated 滚动容器 capture 滚轮已覆盖图表区域，无需再绑 ZRender */
export function bindMpoBarChartWheelToScroll(
  _chart: ECharts | null,
  _scrollEl: HTMLElement | null,
  prevCleanup: (() => void) | null,
): (() => void) | null {
  return prevCleanup
}

/** 急单等纯表格滚动区：与柱图同一套缓动滚轮 */
export function bindMpoTableWheelScroll(scrollEl: HTMLElement | null, prevCleanup?: (() => void) | null) {
  prevCleanup?.()
  if (!scrollEl) return null
  return bindScrollElWheel(scrollEl)
}