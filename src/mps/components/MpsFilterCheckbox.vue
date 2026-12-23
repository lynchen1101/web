<template>
  <div class="mps-filter-field mps-filter-check-field">
    <span v-if="label" class="mps-filter-label">{{ label }}</span>
    <label class="mps-filter-check-control">
      <input
        type="checkbox"
        :checked="modelValue"
        :aria-label="ariaLabel || text"
        @change="onChange"
      />
      <span>{{ text }}</span>
    </label>
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    modelValue: boolean
    text: string
    label?: string
    ariaLabel?: string
  }>(),
  {
    label: '',
    ariaLabel: '',
  },
)

const emit = defineEmits<{
  (event: 'update:modelValue', value: boolean): void
}>()

function onChange(event: Event) {
  emit('update:modelValue', (event.target as HTMLInputElement).checked)
}
</script>
