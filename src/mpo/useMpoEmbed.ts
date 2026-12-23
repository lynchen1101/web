import { computed, inject } from 'vue'
import { useRoute } from 'vue-router'

/** 嵌入 Workspace /material 或 URL ?embed=1 */
export function useMpoEmbed() {
  const route = useRoute()
  const inHub = inject('mpoHubEmbed', false)
  return computed(
    () => inHub || route.query.embed === '1' || route.query.embed === 'true',
  )
}