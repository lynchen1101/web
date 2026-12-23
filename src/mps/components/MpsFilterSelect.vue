<template>
  <MpsFilterField :label="label" :wide="wide">
    <span class="mps-select">
      <select
        :value="modelValue"
        :aria-label="ariaLabel || label"
        @change="onChange"
      >
        <option v-for="option in options" :key="option.value" :value="option.value">
          {{ option.label }}
        </option>
      </select>
    </span>
  </MpsFilterField>
</template>

<script setup lang="ts">
import MpsFilterField from './MpsFilterField.vue'

export interface FilterOption {
  label: string
  value: string
}

withDefaults(
  defineProps<{
    modelValue: string
    options: FilterOption[]
    label?: string
    ariaLabel?: string
    wide?: boolean
  }>(),
  {
    label: '',
    ariaLabel: '',
    wide: false,
  },
)

const emit = defineEmits<{
  (event: 'update:modelValue', value: string): void
}>()

function onChange(event: Event) {
  emit('update:modelValue', (event.target as HTMLSelectElement).value)
}
</script>
