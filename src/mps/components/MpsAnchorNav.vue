<template>
  <nav class="mps-anchor-nav" :aria-label="ariaLabel || '区块导航'">
    <a
      v-for="item in items"
      :key="item.id"
      :href="`#${item.id}`"
      class="mps-anchor-link"
      :class="{ 'is-active': modelValue === item.id }"
      :aria-current="modelValue === item.id ? 'page' : undefined"
      @click.prevent="select(item.id)"
    >
      {{ item.label }}
    </a>
    <button type="button" class="mps-anchor-top" @click="scrollToTop">↑ 顶部</button>
  </nav>
</template>

<script setup lang="ts">
import { nextTick } from 'vue'

export interface AnchorItem {
  id: string
  label: string
}

const props = defineProps<{
  items: AnchorItem[]
  modelValue: string
  ariaLabel?: string
}>()

const emit = defineEmits<{
  (event: 'update:modelValue', value: string): void
}>()

function select(id: string) {
  if (props.modelValue !== id) emit('update:modelValue', id)
  // 切换分页后，将新分页内容对齐到吸顶页签 + 锚点条下方
  nextTick(() => {
    const target = document.getElementById(id)
    if (!target) return
    const tabs = document.querySelector('.mps-tabs-wrap') as HTMLElement | null
    const nav = document.querySelector('.mps-anchor-nav') as HTMLElement | null
    const offset = (tabs?.offsetHeight ?? 0) + (nav?.offsetHeight ?? 0) + 12
    const page = target.closest('.mps-page')
    if (!page) return
    const top = page.scrollTop + target.getBoundingClientRect().top - page.getBoundingClientRect().top - offset
    page.scrollTo({ top: Math.max(0, top), behavior: 'auto' })
  })
}

function scrollToTop() {
  document.querySelector('.mps-page')?.scrollTo({ top: 0, behavior: 'smooth' })
}
</script>
