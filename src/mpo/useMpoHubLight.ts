import { inject } from 'vue'

export function useMpoHubLight() {
  return inject('mpoHubTheme') === 'mps'
}