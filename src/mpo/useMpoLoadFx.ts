import { ref } from 'vue'

/** 与物料计划准确率页一致：首次骨架、切换条件时 SYNC 遮罩 */
export function useMpoLoadFx() {
  const skeleton = ref(true)
  const refreshing = ref(false)
  const chartsHaveData = ref(false)

  function beginLoad() {
    if (chartsHaveData.value) {
      refreshing.value = true
      skeleton.value = false
    } else {
      skeleton.value = true
      refreshing.value = false
    }
  }

  function endLoad() {
    refreshing.value = false
    skeleton.value = false
  }

  function markHasData() {
    chartsHaveData.value = true
    endLoad()
  }

  function markEmpty() {
    chartsHaveData.value = false
    endLoad()
  }

  return { skeleton, refreshing, chartsHaveData, beginLoad, endLoad, markHasData, markEmpty }
}
