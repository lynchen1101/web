<template>
  <div class="mps-plan-table-root">
    <div class="mps-table-scroll" :style="{ maxHeight: maxHeight || undefined, overflowY: maxHeight ? 'auto' : undefined }">
      <table class="mps-table mps-plan-table">
      <thead>
        <tr>
          <th v-for="col in columns" :key="col.key" :class="col.cls">
            <button
              v-if="col.sortable"
              type="button"
              class="mps-th-sort"
              :class="{ 'is-active': sortKey === col.key }"
              @click="toggleSort(col.key)"
            >
              {{ col.label }}
              <span class="mps-sort-caret">{{ sortKey === col.key ? (sortDir === 'desc' ? '▼' : '▲') : '▾' }}</span>
            </button>
            <template v-else>{{ col.label }}</template>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in pagedRows" :key="row.id">
          <td class="mps-code-cell">{{ row.code }}</td>
          <td class="mps-desc-cell"><div class="mps-clamp-2" :title="row.desc">{{ row.desc }}</div></td>
          <td>{{ row.project }}</td>
          <td>{{ row.planner }}</td>
          <td class="mps-num align-right">{{ fmtInt(row.planQty) }}</td>
          <td>
            <span
              class="mps-grade-pill"
              :style="{
                background: PLAN_GRADE_COLOR[row.grade].bg,
                color: PLAN_GRADE_COLOR[row.grade].color,
              }"
            >
              {{ row.grade }} {{ row.validity }}%
            </span>
          </td>
          <td>
            <MiniBars :values="row.main" :other-values="row.proc" mode="pair" />
          </td>
          <td v-for="(value, wi) in row.main" :key="wi" class="mps-week-pair-cell">
            <div>{{ fmtInt(value) }} /</div>
            <div class="mps-proc-val">{{ fmtInt(row.proc[wi]) }}</div>
          </td>
          <td class="mps-cum-cell">
            {{ row.cumulative.map((item) => `${item}%`).join(' › ') }}
          </td>
          <td :class="diffClass(row.qtyDiff)">{{ row.qtyDiff }}</td>
          <td>
            <span class="mps-dev-pill" :class="`is-${row.deviationColor}`">{{ row.deviation }}</span>
          </td>
          <td class="mps-num align-right">{{ fmtInt(row.wip) }}</td>
          <td class="mps-num align-right">{{ fmtInt(row.adjust) }}</td>
          <td class="mps-factory-cell">{{ row.factory }}</td>
        </tr>
        <tr v-if="!pagedRows.length">
          <td colspan="17" class="mps-empty-cell">没有符合条件的物料数据</td>
        </tr>
      </tbody>
      </table>
    </div>
    <div class="mps-table-footer">
      <span>共 {{ total }} 条</span>
      <MpsPagination
        :page="page"
        :page-size="pageSize"
        :total="total"
        @update:page="page = $event"
        @update:page-size="pageSize = $event"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import MiniBars from './MiniBars.vue'
import MpsPagination from './MpsPagination.vue'
import { fmtInt } from '../calc'
import { usePagination } from '../usePagination'
import { PLAN_GRADE_COLOR } from '../constants'
import type { PlanMaterialRow } from '../types'

const props = withDefaults(
  defineProps<{
    rows: PlanMaterialRow[]
    initialSort?: string
    maxHeight?: string
  }>(),
  {
    initialSort: 'planQty_desc',
    maxHeight: '',
  },
)

const columns = [
  { key: 'code', label: '物料', sortable: true, cls: 'col-code' },
  { key: 'desc', label: '物料描述', sortable: true, cls: 'col-desc' },
  { key: 'project', label: '项目号', sortable: true, cls: '' },
  { key: 'planner', label: '计划员', sortable: true, cls: '' },
  { key: 'planQty', label: '计划量', sortable: true, cls: 'align-right' },
  { key: 'validity', label: '有效性', sortable: true, cls: '' },
  { key: 'shape', label: '分周形状', sortable: false, cls: '' },
  { key: 'w1', label: 'WK1 主/加工', sortable: false, cls: '' },
  { key: 'w2', label: 'WK2 主/加工', sortable: false, cls: '' },
  { key: 'w3', label: 'WK3 主/加工', sortable: false, cls: '' },
  { key: 'w4', label: 'WK4 主/加工', sortable: false, cls: '' },
  { key: 'cum', label: '累计有效性', sortable: true, cls: '' },
  { key: 'qtyDiff', label: '量差', sortable: true, cls: '' },
  { key: 'deviation', label: '偏差类型', sortable: true, cls: '' },
  { key: 'wip', label: '在制工单', sortable: false, cls: 'align-right' },
  { key: 'adjust', label: '加工调整', sortable: false, cls: 'align-right' },
  { key: 'factory', label: '工厂', sortable: true, cls: '' },
]

const sortKey = ref('')
const sortDir = ref<'asc' | 'desc'>('desc')

watch(
  () => props.initialSort,
  (value) => {
    const [key, dir] = (value || 'planQty_desc').split('_')
    sortKey.value = key
    sortDir.value = dir === 'asc' ? 'asc' : 'desc'
  },
  { immediate: true },
)

function toggleSort(key: string) {
  if (sortKey.value === key) {
    sortDir.value = sortDir.value === 'desc' ? 'asc' : 'desc'
  } else {
    sortKey.value = key
    sortDir.value = key === 'code' || key === 'desc' || key === 'project' || key === 'planner' || key === 'factory' ? 'asc' : 'desc'
  }
}

function sortValue(row: PlanMaterialRow, key: string): number | string {
  switch (key) {
    case 'code':
      return row.code
    case 'desc':
      return row.desc
    case 'project':
      return row.project
    case 'planner':
      return row.planner
    case 'planQty':
      return row.planQty
    case 'validity':
      return row.validity
    case 'cum':
      return row.cumulative[3]
    case 'qtyDiff':
      return parseFloat(row.qtyDiff.replace(/[+%]/g, '')) || 0
    case 'deviation':
      return row.deviation
    case 'factory':
      return row.factory
    default:
      return 0
  }
}

const sortedRows = computed(() => {
  if (!sortKey.value) return props.rows
  const key = sortKey.value
  const direction = sortDir.value === 'asc' ? 1 : -1
  return [...props.rows].sort((a, b) => {
    const av = sortValue(a, key)
    const bv = sortValue(b, key)
    if (typeof av === 'string' && typeof bv === 'string') return av.localeCompare(bv) * direction
    return ((av as number) - (bv as number)) * direction
  })
})

const { page, pageSize, total, paged: pagedRows } = usePagination(sortedRows)

watch(
  () => props.rows,
  () => {
    page.value = 1
  },
)

watch([sortKey, sortDir], () => {
  page.value = 1
})

function diffClass(value: string) {
  if (value.startsWith('+')) return 'text-up mps-bold'
  if (value.startsWith('-')) return 'text-down mps-bold'
  return 'mps-muted'
}
</script>
