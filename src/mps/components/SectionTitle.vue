<template>
  <div class="mps-section-bar">
    <h2><b v-if="index">{{ index }}</b>{{ text }}</h2>
    <div v-if="$slots.actions" class="mps-section-actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ title: string }>()
const numerals = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十']

const parts = computed(() => {
  const matched = props.title.match(/^([一二三四五六七八九十]+)、\s*(.+)$/)
  if (!matched) return { index: '', text: props.title }
  const order = numerals.indexOf(matched[1])
  return {
    index: order >= 0 ? String(order + 1).padStart(2, '0') : matched[1],
    text: matched[2],
  }
})

const index = computed(() => parts.value.index)
const text = computed(() => parts.value.text)
</script>
