<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { notifyEmbedReady } from '../embed'
import { findOperationsPath } from '../navigation'

const route = useRoute()
const router = useRouter()
const error = ref('')

/** 入口页失败时也通知宿主揭开，避免骨架屏一直挡住错误文案 */
watch(error, value => {
  if (!value || window.parent === window) return
  notifyEmbedReady(route.path, 'error')
})

onMounted(async () => {
  try {
    const path = await findOperationsPath()
    if (!path) {
      error.value = '未找到运营一致性报表'
      return
    }
    await router.replace({ path, query: route.query })
  } catch (e) {
    error.value = e instanceof Error ? e.message : '运营一致性报表加载失败'
  }
})
</script>

<template>
  <p v-if="error" class="banner" role="alert">{{ error }}</p>
  <p v-else class="muted">正在打开运营一致性报表…</p>
</template>
