<template>
  <NSpin
    class="page-spin"
    :class="{ 'page-spin--fill': fill }"
    :show="show"
    :delay="150"
    size="medium"
    description="数据加载中…"
    :content-class="contentClass"
  >
    <slot />
  </NSpin>
</template>

<script setup lang="ts">
import { NSpin } from 'naive-ui'

/**
 * fill：作为路由页根节点，外壳不滚动、spinner 居中于可视区；页面原有布局/滚动类通过 contentClass 落到内容层。
 * 非 fill：外壳即页面本身（随内容滚动），spinner 固定在顶部附近，避免长页面居中后落到首屏外。
 */
defineProps<{ show: boolean; fill?: boolean; contentClass?: string }>()
</script>

<style>
.page-spin.n-spin-container > .n-spin-body {
  z-index: 10;
  padding: 16px 24px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.72);
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.08);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}

.page-spin:not(.page-spin--fill).n-spin-container > .n-spin-body {
  top: 200px;
  transform: translateX(-50%);
}

.page-spin--fill {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.page-spin--fill > .n-spin-content {
  flex: 1;
  min-height: 0;
}
</style>
