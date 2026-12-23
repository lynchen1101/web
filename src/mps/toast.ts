import { ref } from 'vue'

export const toastMessage = ref('')
let timer: number | undefined

export function showMpsToast(message: string) {
  toastMessage.value = message
  if (timer) window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    toastMessage.value = ''
  }, 2400)
}
