<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ChartPanel from './ChartPanel.vue'
import {
  cellCss,
  cellIntersects,
  cellKey,
  colName,
  displayText,
  isCovered,
  spanOf,
  type Cell,
  type Merge,
  type Range,
  type Template,
} from '../grid'
import type { ChartView } from '../types'

const props = defineProps<{
  template: Template
  readonly?: boolean
  document?: boolean
  selection?: Range | null
  editing?: { r: number; c: number; text: string } | null
  charts?: ChartView[]
}>()

const emit = defineEmits<{
  selectStart: [payload: { r: number; c: number; shift: boolean; merge: Merge | null }]
  selectExtend: [payload: { r: number; c: number }]
  edit: [payload: { r: number; c: number }]
  editInput: [text: string]
  commitEdit: []
  cancelEdit: []
  dropField: [payload: { r: number; c: number; dataset: string; field: string }]
  resizeCol: [payload: { c: number; width: number }]
}>()

const pointing = ref(false)
const headless = computed(() => props.readonly && props.document)
const gutter = computed(() => headless.value ? 0 : 42)
const sheetWidth = computed(() => gutter.value + props.template.colWidths.reduce((sum, width) => sum + (width || 0), 0))
const sheetStyle = computed(() => headless.value
  ? { width: '100%', minWidth: `${sheetWidth.value}px` }
  : { width: `${sheetWidth.value}px` })
const rowLimit = computed(() => {
  if (!headless.value) return props.template.rowCount
  let last = 0
  for (let r = 0; r < props.template.rowCount; r++) {
    for (let c = 0; c < props.template.colCount; c++) {
      if (isCovered(props.template.merges, r, c)) continue
      const cell = props.template.cells[cellKey(r, c)]
      if (!cell) continue
      const has = !!cell.binding || !!(cell.text || '').trim() || (!!cell.kind && cell.kind !== 'text')
      if (!has) continue
      last = Math.max(last, r + (spanOf(props.template.merges, r, c).rowSpan || 1))
    }
  }
  return Math.max(last, 1)
})

function media(cell?: Cell) {
  if (!cell || cell.binding || !cell.text || cell.text.startsWith('=') || cell.text.startsWith('#{')) return ''
  if (cell.kind === 'image' && (cell.text.startsWith('http://') || cell.text.startsWith('https://') || cell.text.startsWith('data:image'))) {
    return cell.text
  }
  if (cell.kind === 'qrcode' || cell.kind === 'barcode') {
    return `/api/codes?type=${cell.kind === 'barcode' ? 'barcode' : 'qr'}&text=${encodeURIComponent(cell.text)}`
  }
  return ''
}

function chartOf(cell?: Cell) {
  if (!cell || cell.kind !== 'chart' || !cell.text) return null
  return (props.charts || []).find((chart) => chart.title === cell.text) ?? null
}

function sticky(r: number, c: number): Record<string, string> {
  const style: Record<string, string> = {}
  const freezeCols = props.template.freezeCols || 0
  const freezeRows = props.template.freezeRows || 0
  if (c < freezeCols) {
    let left = gutter.value
    for (let i = 0; i < c; i++) left += props.template.colWidths[i] || 0
    style.left = `${left}px`
    style.position = 'sticky'
    style.zIndex = r < freezeRows ? '6' : '4'
  }
  if (r < freezeRows) {
    let top = 26
    for (let i = 0; i < r; i++) top += props.template.rowHeights[i] || 0
    style.top = `${top}px`
    style.position = 'sticky'
    if (!style.zIndex) style.zIndex = '3'
  }
  return style
}

function paint(r: number, c: number) {
  const cell = cellAt(r, c)
  const style = { ...cellCss(cell), ...sticky(r, c) }
  const frozen = r < (props.template.freezeRows || 0) || c < (props.template.freezeCols || 0)
  if (frozen && !style.background) style.background = '#ffffff'
  return style
}

function colHeadStyle(c: number) {
  const freezeCols = props.template.freezeCols || 0
  if (c >= freezeCols) return {}
  let left = gutter.value
  for (let i = 0; i < c; i++) left += props.template.colWidths[i] || 0
  return { left: `${left}px`, zIndex: '6' }
}

function rowHeadStyle(r: number) {
  const freezeRows = props.template.freezeRows || 0
  if (r >= freezeRows) return {}
  let top = 26
  for (let i = 0; i < r; i++) top += props.template.rowHeights[i] || 0
  return { top: `${top}px`, zIndex: '4' }
}

function cellAt(r: number, c: number): Cell | undefined {
  return props.template.cells[cellKey(r, c)]
}

function selected(r: number, c: number) {
  return !!props.selection && cellIntersects(props.template.merges, r, c, props.selection)
}

function onMouseDown(r: number, c: number, event: MouseEvent) {
  if (props.readonly || event.button !== 0) return
  if ((event.target as HTMLElement).tagName === 'INPUT') return
  event.preventDefault()
  pointing.value = true
  const merge = props.template.merges.find((item) => item.r === r && item.c === c) ?? null
  emit('selectStart', { r, c, shift: event.shiftKey, merge })
}

function onMouseEnter(r: number, c: number) {
  if (props.readonly || !pointing.value) return
  emit('selectExtend', { r, c })
}

function onDrop(r: number, c: number, event: DragEvent) {
  if (props.readonly) return
  const raw = event.dataTransfer?.getData('application/json')
  if (!raw) return
  const payload = JSON.parse(raw) as { dataset: string; field: string }
  emit('dropField', { r, c, dataset: payload.dataset, field: payload.field })
}

function startResize(column: number, event: MouseEvent) {
  const startX = event.clientX
  const startWidth = props.template.colWidths[column]
  const move = (ev: MouseEvent) => emit('resizeCol', { c: column, width: startWidth + ev.clientX - startX })
  const up = () => {
    window.removeEventListener('mousemove', move)
    window.removeEventListener('mouseup', up)
  }
  window.addEventListener('mousemove', move)
  window.addEventListener('mouseup', up)
}

function stopPointing() {
  pointing.value = false
}

onMounted(() => window.addEventListener('mouseup', stopPointing))
onBeforeUnmount(() => window.removeEventListener('mouseup', stopPointing))

watch(() => props.editing, async (editing) => {
  if (!editing) return
  await nextTick()
  const input = document.querySelector('.cell-editor') as HTMLInputElement | null
  input?.focus()
  input?.select()
})
</script>

<template>
  <div class="grid-scroll">
    <table class="sheet" :class="{ document: headless }" :style="sheetStyle">
      <colgroup>
        <col v-if="!headless" style="width: 42px" />
        <col v-for="c in template.colCount" :key="c" :style="{ width: template.colWidths[c - 1] + 'px' }" />
      </colgroup>
      <thead v-if="!headless">
        <tr>
          <th class="corner"></th>
          <th v-for="c in template.colCount" :key="c" class="col-head" :style="colHeadStyle(c - 1)">
            {{ colName(c - 1) }}
            <span v-if="!readonly" class="resize" @mousedown.stop.prevent="startResize(c - 1, $event)" />
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in rowLimit" :key="r" :style="{ height: template.rowHeights[r - 1] + 'px' }">
          <th v-if="!headless" class="row-head" :style="rowHeadStyle(r - 1)">{{ r }}</th>
          <template v-for="c in template.colCount" :key="`${r}-${c}`">
            <td
              v-if="!isCovered(template.merges, r - 1, c - 1)"
              :rowspan="spanOf(template.merges, r - 1, c - 1).rowSpan"
              :colspan="spanOf(template.merges, r - 1, c - 1).colSpan"
              :class="{ selected: !readonly && selected(r - 1, c - 1) }"
              :style="paint(r - 1, c - 1)"
              :title="displayText(cellAt(r - 1, c - 1))"
              @mousedown="onMouseDown(r - 1, c - 1, $event)"
              @mouseenter="onMouseEnter(r - 1, c - 1)"
              @dblclick="emit('edit', { r: r - 1, c: c - 1 })"
              @dragover.prevent
              @drop.prevent="onDrop(r - 1, c - 1, $event)"
            >
              <input
                v-if="editing && editing.r === r - 1 && editing.c === c - 1"
                class="cell-editor"
                :value="editing.text"
                @input="emit('editInput', ($event.target as HTMLInputElement).value)"
                @blur="emit('commitEdit')"
                @keydown.enter.prevent="emit('commitEdit')"
                @keydown.esc.prevent="emit('cancelEdit')"
              />
              <img v-else-if="media(cellAt(r - 1, c - 1))" class="cell-image" :src="media(cellAt(r - 1, c - 1))" alt="" />
              <ChartPanel v-else-if="chartOf(cellAt(r - 1, c - 1))" class="compact" :chart="chartOf(cellAt(r - 1, c - 1))!" />
              <span v-else class="cell-text">{{ displayText(cellAt(r - 1, c - 1)) }}</span>
            </td>
          </template>
        </tr>
      </tbody>
    </table>
  </div>
</template>
