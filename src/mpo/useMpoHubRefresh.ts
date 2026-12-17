import { inject, ref, watch, type Ref } from 'vue'

/** /material 顶栏「刷新数据」→ 与 MPS refreshKey 相同语义 */
export function useMpoHubRefresh(reload: () => void | Promise<void>) {
  const refreshKey = inject<Ref<number>>('mpoHubRefreshKey', ref(0))
  watch(refreshKey, () => {
    void reload()
  })
}