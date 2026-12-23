<template>
  <div class="mps-filter-bar" role="search" :aria-label="ariaLabel || '筛选条件'">
    <div class="mps-filter-fields">
      <slot />
    </div>
    <div v-if="$slots.actions" class="mps-filter-actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    ariaLabel?: string
  }>(),
  { ariaLabel: '' },
)
</script>
