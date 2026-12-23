<template>
  <div class="mps-pagination">
    <button type="button" :disabled="page <= 1" @click="go(page - 1)">上一页</button>
    <span>第 <b>{{ page }}</b> / {{ totalPages }} 页</span>
    <button type="button" :disabled="page >= totalPages" @click="go(page + 1)">下一页</button>
    <label class="mps-page-size">
      每页
      <span class="mps-select mps-select-inline">
        <select :value="pageSize" aria-label="每页条数" @change="onSizeChange">
          <option v-for="size in sizes" :key="size" :value="size">{{ size }}</option>
        </select>
      </span>
      {{ unit }}
    </label>
  </div>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import { PAGE_SIZE_OPTIONS } from '../usePagination'

const props = withDefaults(
  defineProps<{
    page: number
    pageSize: number
    total: number
    sizes?: number[]
    unit?: string
  }>(),
  {
    sizes: () => PAGE_SIZE_OPTIONS,
    unit: '条',
  },
)

const emit = defineEmits<{
  (event: 'update:page', value: number): void
  (event: 'update:pageSize', value: number): void
}>()

const totalPages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))

watch(totalPages, (pages) => {
  if (props.page > pages) emit('update:page', pages)
})

function go(next: number) {
  const clamped = Math.min(Math.max(1, next), totalPages.value)
  if (clamped !== props.page) emit('update:page', clamped)
}

function onSizeChange(event: Event) {
  const value = Number((event.target as HTMLSelectElement).value)
  emit('update:pageSize', value)
  emit('update:page', 1)
}
</script>
