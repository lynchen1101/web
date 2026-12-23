<template>
  <div class="mps-filter-field" :class="{ 'is-wide': wide }">
    <span v-if="label" class="mps-filter-label">{{ label }}</span>
    <slot />
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    label?: string
    wide?: boolean
  }>(),
  { label: '', wide: false },
)
</script>
