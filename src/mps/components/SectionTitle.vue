<template>
  <div class="mps-section-bar">
    <h2>{{ title }}</h2>
    <div v-if="$slots.actions" class="mps-section-actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string }>()
</script>
