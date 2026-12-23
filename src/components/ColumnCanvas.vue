<script setup lang="ts">
import { cellKey, displayText, type Template } from '../grid'

const props = defineProps<{
  template: Template
  titleRow: number
  headerRow: number
  detailRow: number
  selectedCol: number
  titleSelected: boolean
}>()

const emit = defineEmits<{
  selectColumn: [column: number]
  selectTitle: []
  dropField: [payload: { column: number; dataset: string; field: string }]
  resizeCol: [payload: { c: number; width: number }]
  addColumn: []
}>()

function textAt(row: number, column: number) {
  if (row < 0) return ''
  return props.template.cells[cellKey(row, column)]?.text?.trim() || ''
}

function fieldAt(column: number) {
  const cell = props.template.cells[cellKey(props.detailRow, column)]
  return cell?.binding ? displayText(cell) : ''
}

function onDrop(column: number, event: DragEvent) {
  const raw = event.dataTransfer?.getData('application/json')
  if (!raw) return
  const payload = JSON.parse(raw) as { dataset: string; field: string }
  if (!payload.dataset || !payload.field) return
  emit('dropField', { column, dataset: payload.dataset, field: payload.field })
}

function startResize(column: number, event: MouseEvent) {
  const startX = event.clientX
  const startWidth = props.template.colWidths[column] || 120
  const move = (ev: MouseEvent) => emit('resizeCol', { c: column, width: startWidth + ev.clientX - startX })
  const up = () => {
    window.removeEventListener('mousemove', move)
    window.removeEventListener('mouseup', up)
  }
  window.addEventListener('mousemove', move)
  window.addEventListener('mouseup', up)
}
</script>

<template>
  <div class="column-canvas">
    <div class="column-sheet">
      <button
        v-if="titleRow >= 0"
        type="button"
        class="column-title"
        :class="{ selected: titleSelected }"
        @click="emit('selectTitle')"
      >{{ textAt(titleRow, 0) || '报表标题' }}</button>
      <div class="column-table">
        <div
          v-for="column in template.colCount"
          :key="column"
          class="column-card"
          role="button"
          tabindex="0"
          :aria-label="textAt(headerRow, column - 1) || '未命名列'"
          :class="{ selected: !titleSelected && selectedCol === column - 1 }"
          :style="{ width: (template.colWidths[column - 1] || 120) + 'px' }"
          @click="emit('selectColumn', column - 1)"
          @keydown.enter.prevent="emit('selectColumn', column - 1)"
          @dragover.prevent
          @drop.prevent="onDrop(column - 1, $event)"
        >
          <header>{{ textAt(headerRow, column - 1) || '未命名' }}</header>
          <div class="column-field">{{ fieldAt(column - 1) || '拖入字段' }}</div>
          <span class="resize" @mousedown.stop.prevent="startResize(column - 1, $event)" />
        </div>
        <button type="button" class="column-add" @click="emit('addColumn')">添加列</button>
      </div>
    </div>
    <p class="column-caption">点一列即可改列名和字段。预览时这一行会按数据向下展开。</p>
  </div>
</template>
