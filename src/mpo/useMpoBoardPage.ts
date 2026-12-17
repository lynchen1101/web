import { inject, onBeforeUnmount, watch, type Ref } from 'vue'

/** 挂载物料计划看板页时应用壳层；/material 浅色 hub 不加深色 body */
export function useMpoBoardPage(embed: Ref<boolean>) {
  const hubTheme = inject<'mps' | null>('mpoHubTheme', null)
  const useDarkShell = hubTheme !== 'mps'

  if (typeof document !== 'undefined' && useDarkShell) {
    document.body.classList.add('mpo-board-page')
  }

  watch(
    embed,
    (v) => document.documentElement.classList.toggle('embed', v),
    { immediate: true },
  )

  onBeforeUnmount(() => {
    if (useDarkShell) document.body.classList.remove('mpo-board-page')
    document.documentElement.classList.remove('embed')
  })
}