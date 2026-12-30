<template>
  <nav class="mps-anchor-nav" :aria-label="ariaLabel || '区块导航'">
    <a
      v-for="(item, index) in items"
      :key="item.id"
      :href="`#${item.id}`"
      class="mps-anchor-link"
      :class="{ 'is-active': modelValue === item.id }"
      :aria-current="modelValue === item.id ? 'page' : undefined"
      @click.prevent="select(item.id)"
    >
      <b class="mps-anchor-index" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</b>{{ item.label }}
    </a>
    <button type="button" class="mps-anchor-top" @click="scrollToTop">↑ 顶部</button>
  </nav>
</template>

<script setup lang="ts">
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
}

function scrollToTop() {
  document.querySelector('.mps-page')?.scrollTo({ top: 0, behavior: 'smooth' })
}
</script>
