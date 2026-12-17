import { nextTick } from 'vue'

/** Tab 切换后容器宽高可能为 0，轮询直至可初始化 ECharts */
export async function waitForChartLayout(...elements: Array<HTMLElement | null | undefined>) {
  await nextTick()
  for (let i = 0; i < 24; i++) {
    const ok = elements.every((el) => el && el.getBoundingClientRect().width >= 2)
    if (ok) return true
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  }
  return elements.every((el) => el && el.getBoundingClientRect().width >= 2)
}