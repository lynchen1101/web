// 沿用部署时提供的 ECharts 和数据集配置，每个资源只加载一次。
const assets = new Map<string, Promise<void>>()
export function loadAsset(src: string) {
  const cached = assets.get(src)
  if (cached) return cached
  const ready = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = src
    script.onload = () => resolve()
    script.onerror = () => {
      assets.delete(src)
      script.remove()
      reject(new Error(`加载失败：${src}`))
    }
    document.head.appendChild(script)
  })
  assets.set(src, ready)
  return ready
}

export type ChartOption = Record<string, unknown>
export interface Chart {
  title: string
  option: ChartOption
  height?: number
  wide?: boolean
}

export function roundQty(value: unknown) {
  const n = Number(value)
  return Number.isFinite(n) ? Math.round(n) : 0
}

export const numberText = (value: unknown) =>
  value == null || value === '' || !Number.isFinite(Number(value)) ? '—' : Number(value).toLocaleString('zh-CN')

/** 运营看板等：展示用整数四舍五入，不参与 SQL 聚合。 */
export const numberTextRounded = (value: unknown) =>
  value == null || value === '' || !Number.isFinite(Number(value)) ? '—' : roundQty(value).toLocaleString('zh-CN')
