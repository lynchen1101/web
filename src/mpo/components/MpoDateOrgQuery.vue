<template>
  <section class="panel board-query mpo-query-bar">
    <div class="filters">
      <label>
        开始日期
        <span class="date-field">
          <input id="mpo-f-start" v-model="startDate" type="date" />
          <button type="button" class="date-picker-btn" aria-label="选择日期" title="选择日期" @click="openPicker('mpo-f-start')" />
        </span>
      </label>
      <label>
        结束日期
        <span class="date-field">
          <input id="mpo-f-end" v-model="endDate" type="date" />
          <button type="button" class="date-picker-btn" aria-label="选择日期" title="选择日期" @click="openPicker('mpo-f-end')" />
        </span>
      </label>
      <label>
        组织
        <select v-model="organizationCode" class="sel" @change="emit('search')">
          <option value="">全部组织</option>
          <option v-for="code in orgChoices" :key="code" :value="code">{{ code }}</option>
        </select>
      </label>
      <button type="button" class="btn" :disabled="disabled" @click="emit('search')">查询</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onMounted, watch } from 'vue'
import { queryParamsFromSearch } from '../queryParams'
import { mpoPrDefaultRange, mpoReportDefaultRange } from '../mpoPrDateDefaults'

const props = defineProps<{
  orgChoices: string[]
  /** true：结束日默认为本周一（急单数量） */
  weekMondayEnd?: boolean
  usePrDefaults?: boolean
  disabled?: boolean
}>()

const emit = defineEmits<{ search: [] }>()

const startDate = defineModel<string>('startDate', { required: true })
const endDate = defineModel<string>('endDate', { required: true })
const organizationCode = defineModel<string>('organizationCode', { required: true })

onMounted(() => {
  if (startDate.value && endDate.value) return
  const q = new URLSearchParams(location.search)
  const p = queryParamsFromSearch(location.search)
  const dr =
    props.usePrDefaults !== false
      ? props.weekMondayEnd
        ? mpoPrDefaultRange()
        : mpoReportDefaultRange()
      : null
  if (!startDate.value) {
    startDate.value = q.has('start_date') ? p.start_date : dr?.start_date || p.start_date
  }
  if (!endDate.value) {
    endDate.value = q.has('end_date') ? p.end_date : dr?.end_date || p.end_date
  }
  if (!organizationCode.value) {
    organizationCode.value = p.organization_code || ''
  }
})

watch(
  () => props.orgChoices,
  (choices) => {
    if (!organizationCode.value || !choices.length) return
    const hit = choices.some((c) => String(c) === String(organizationCode.value))
    if (!hit) organizationCode.value = ''
  },
)

function openPicker(id: string) {
  const input = document.getElementById(id) as HTMLInputElement | null
  if (!input) return
  if (typeof input.showPicker === 'function') input.showPicker()
  else input.focus()
}
</script>