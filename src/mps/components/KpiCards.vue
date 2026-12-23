<template>
  <div class="mps-kpi-row">
    <article
      v-for="item in kpis"
      :key="item.key"
      class="mps-kpi-card"
      :class="`tone-${item.tone}`"
    >
      <div class="mps-kpi-label">{{ item.label }}</div>
      <div class="mps-kpi-value">{{ item.value }}</div>
      <div v-if="item.hint" class="mps-kpi-hint">{{ item.hint }}</div>
      <div
        v-if="item.delta"
        class="mps-kpi-delta"
        :class="item.deltaTone === 'neutral' ? 'is-neutral' : item.deltaTone === 'good' ? 'is-good' : 'is-alert'"
      >
        {{ item.delta }}
      </div>
    </article>
  </div>
</template>

<script setup lang="ts">
import type { KpiItem } from '../types'

defineProps<{ kpis: KpiItem[] }>()
</script>
