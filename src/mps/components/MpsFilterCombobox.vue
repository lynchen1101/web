<template>
  <MpsFilterField :label="label" :wide="wide">
    <div ref="root" class="mps-combobox" :class="{ 'is-open': open }">
      <button
        type="button"
        class="mps-combobox-trigger"
        :aria-label="ariaLabel || label"
        :aria-expanded="open"
        @click="toggle"
      >
        <span class="mps-combobox-value">{{ selectedLabel }}</span>
        <span class="mps-combobox-caret">▾</span>
      </button>
      <div v-if="open" class="mps-combobox-panel">
        <input
          ref="searchInput"
          v-model="query"
          class="mps-combobox-search"
          type="text"
          :placeholder="placeholder || '搜索选项'"
          @keydown.esc="close"
        />
        <div class="mps-combobox-list" role="listbox">
          <button
            v-for="option in filteredOptions"
            :key="option.value"
            type="button"
            role="option"
            class="mps-combobox-option"
            :class="{ 'is-selected': option.value === modelValue }"
            :aria-selected="option.value === modelValue"
            @click="choose(option)"
          >
            {{ option.label }}
          </button>
          <div v-if="!filteredOptions.length" class="mps-combobox-empty">无匹配选项</div>
        </div>
      </div>
    </div>
  </MpsFilterField>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import MpsFilterField from './MpsFilterField.vue'
import type { FilterOption } from './MpsFilterSelect.vue'

const props = withDefaults(
  defineProps<{
    modelValue: string
    options: FilterOption[]
    label?: string
    placeholder?: string
    ariaLabel?: string
    wide?: boolean
  }>(),
  {
    label: '',
    placeholder: '搜索选项',
    ariaLabel: '',
    wide: false,
  },
)

const emit = defineEmits<{
  (event: 'update:modelValue', value: string): void
}>()

const open = ref(false)
const query = ref('')
const root = ref<HTMLElement | null>(null)
const searchInput = ref<HTMLInputElement | null>(null)

const selectedLabel = computed(
  () => props.options.find((option) => option.value === props.modelValue)?.label ?? props.modelValue,
)

const filteredOptions = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  if (!keyword) return props.options
  return props.options.filter(
    (option) =>
      option.label.toLowerCase().includes(keyword) || option.value.toLowerCase().includes(keyword),
  )
})

function toggle() {
  open.value = !open.value
  if (open.value) {
    query.value = ''
    nextTick(() => searchInput.value?.focus())
  }
}

function close() {
  open.value = false
}

function choose(option: FilterOption) {
  emit('update:modelValue', option.value)
  close()
}

function onDocumentClick(event: MouseEvent) {
  if (root.value && !root.value.contains(event.target as Node)) close()
}

onMounted(() => document.addEventListener('click', onDocumentClick))
onBeforeUnmount(() => document.removeEventListener('click', onDocumentClick))
</script>
