import { computed, ref, watch, type ComputedRef } from 'vue'

export const PAGE_SIZE_OPTIONS = [5, 10, 15, 20, 30, 50, 100]

export function usePagination<T>(source: ComputedRef<T[]>, initialPageSize = 30) {
  const page = ref(1)
  const pageSize = ref(initialPageSize)
  const total = computed(() => source.value.length)
  const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))

  watch([total, pageSize], () => {
    if (page.value > totalPages.value) page.value = totalPages.value
    if (page.value < 1) page.value = 1
  })

  const paged = computed(() => {
    const start = (page.value - 1) * pageSize.value
    return source.value.slice(start, start + pageSize.value)
  })

  return { page, pageSize, total, totalPages, paged }
}
