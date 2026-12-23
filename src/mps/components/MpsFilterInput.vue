<template>
  <MpsFilterField :label="label" :wide="wide">
    <input
      :type="type"
      :value="modelValue"
      :placeholder="placeholder"
      :aria-label="ariaLabel || label || placeholder"
      @input="onInput"
    />
  </MpsFilterField>
</template>

<script setup lang="ts">
import MpsFilterField from './MpsFilterField.vue'

withDefaults(
  defineProps<{
    modelValue: string
    label?: string
    placeholder?: string
    ariaLabel?: string
    type?: string
    wide?: boolean
  }>(),
  {
    label: '',
    placeholder: '',
    ariaLabel: '',
    type: 'text',
    wide: false,
  },
)

const emit = defineEmits<{
  (event: 'update:modelValue', value: string): void
}>()

function onInput(event: Event) {
  emit('update:modelValue', (event.target as HTMLInputElement).value)
}
</script>
