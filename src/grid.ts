export const MAX_ROWS = 200
export const MAX_COLS = 120
export const DEFAULT_COL_WIDTH = 120
export const DEFAULT_ROW_HEIGHT = 28

export interface CellStyle {
  bold?: boolean
  fontSize?: number
  align?: 'left' | 'center' | 'right'
  valign?: 'top' | 'middle' | 'bottom'
  wrap?: boolean
  decimals?: number
  color?: string
  background?: string
  image?: string
  border?: boolean
}

export interface Binding {
  dataset: string
  field: string
  expand: 'value' | 'down' | 'right'
}

export interface CellRule {
  op: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'ne' | 'contains'
  value: string
  color?: string
  background?: string
}

export interface Cell {
  text?: string
  binding?: Binding | null
  style?: CellStyle
  kind?: 'text' | 'image' | 'qrcode' | 'barcode' | 'chart'
  dict?: string
  rules?: CellRule[]
}

export interface Merge {
  r: number
  c: number
  rowSpan: number
  colSpan: number
}

export interface ReportParam {
  name: string
  label: string
  type: 'text' | 'number' | 'date' | 'select' | 'range'
  defaultValue?: string
  options?: string
}

export interface ReportChart {
  title: string
  type: 'bar' | 'line' | 'pie'
  dataset: string
  categoryField: string
  valueField: string
}

export interface ReportGroup {
  field: string
  fields?: string[]
  subtotal?: boolean
  total?: boolean
  subtotalLabel?: string
  totalLabel?: string
}

export interface DictItem {
  value: string
  label: string
}

export interface DataDict {
  name: string
  items: DictItem[]
}

export interface ReportPivot {
  dataset: string
  rowField: string
  colField: string
  valueField: string
  rowFields?: string[]
  colFields?: string[]
  rowLabels?: string[]
  row: number
  col: number
}

export interface ReportLink {
  masterDataset: string
  masterField: string
  detailDataset: string
  detailField: string
}

export interface Template {
  rowCount: number
  colCount: number
  colWidths: number[]
  rowHeights: number[]
  merges: Merge[]
  cells: Record<string, Cell>
  params?: ReportParam[]
  charts?: ReportChart[]
  group?: ReportGroup
  freezeRows?: number
  freezeCols?: number
  dicts?: DataDict[]
  pivot?: ReportPivot
  link?: ReportLink
  layout?: Array<'filter' | 'table' | 'chart'>
}

export interface Range {
  r1: number
  c1: number
  r2: number
  c2: number
}

export function normalizeLayout(layout?: Array<string>) {
  const allowed = ['filter', 'table', 'chart'] as const
  if (!layout) return ['filter', 'table', 'chart'] as Array<(typeof allowed)[number]>
  return layout.filter((item): item is (typeof allowed)[number] => allowed.includes(item as (typeof allowed)[number]))
}

export function cellKey(r: number, c: number) {
  return `${r},${c}`
}

export function colName(index: number) {
  let n = index + 1
  let label = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    label = String.fromCharCode(65 + rem) + label
    n = Math.floor((n - 1) / 26)
  }
  return label
}

export function normalizeRange(range: Range): Range {
  return {
    r1: Math.min(range.r1, range.r2),
    c1: Math.min(range.c1, range.c2),
    r2: Math.max(range.r1, range.r2),
    c2: Math.max(range.c1, range.c2),
  }
}

export function normalizeTemplate(input: Template): Template {
  const rowCount = Math.max(1, input.rowCount || 1)
  const colCount = Math.max(1, input.colCount || 1)
  const colWidths = (input.colWidths || []).slice()
  while (colWidths.length < colCount) colWidths.push(DEFAULT_COL_WIDTH)
  colWidths.length = colCount
  const rowHeights = (input.rowHeights || []).slice()
  while (rowHeights.length < rowCount) rowHeights.push(DEFAULT_ROW_HEIGHT)
  rowHeights.length = rowCount
  return {
    rowCount,
    colCount,
    colWidths,
    rowHeights,
    merges: (input.merges || []).map((merge) => ({ ...merge })),
    cells: { ...(input.cells || {}) },
    params: (input.params || []).map((param) => ({ ...param })),
    charts: (input.charts || []).map((chart) => ({ ...chart })),
    group: normalizeGroup(input.group),
    freezeRows: Math.max(0, Math.min(8, input.freezeRows || 0)),
    freezeCols: Math.max(0, Math.min(8, input.freezeCols || 0)),
    dicts: (input.dicts || []).map((dict) => ({ name: dict.name, items: (dict.items || []).map((item) => ({ ...item })) })),
    pivot: input.pivot?.dataset ? {
      ...input.pivot,
      rowFields: (input.pivot.rowFields || []).filter(Boolean),
      colFields: (input.pivot.colFields || []).filter(Boolean),
      rowLabels: (input.pivot.rowLabels || []).filter(Boolean),
    } : undefined,
    link: input.link?.masterDataset ? { ...input.link } : undefined,
    layout: normalizeLayout(input.layout),
  }
}

function normalizeGroup(group?: ReportGroup): ReportGroup | undefined {
  if (!group) return undefined
  const fields = (group.fields || []).map((field) => field.trim()).filter(Boolean)
  const field = (group.field || fields[0] || '').trim()
  if (!field) return undefined
  return {
    field,
    fields: fields.length ? fields : [field],
    subtotal: group.subtotal !== false,
    total: group.total !== false,
    subtotalLabel: group.subtotalLabel || '小计',
    totalLabel: group.totalLabel || '合计',
  }
}

export function mergeAt(merges: Merge[], r: number, c: number): Merge | null {
  return merges.find((merge) => r >= merge.r && r < merge.r + merge.rowSpan && c >= merge.c && c < merge.c + merge.colSpan) ?? null
}

export function isCovered(merges: Merge[], r: number, c: number) {
  const merge = mergeAt(merges, r, c)
  return !!merge && (merge.r !== r || merge.c !== c)
}

export function spanOf(merges: Merge[], r: number, c: number) {
  const merge = mergeAt(merges, r, c)
  if (!merge || merge.r !== r || merge.c !== c) {
    return { rowSpan: 1, colSpan: 1 }
  }
  return { rowSpan: merge.rowSpan, colSpan: merge.colSpan }
}

export function displayText(cell?: Cell) {
  if (!cell) return ''
  if (cell.binding?.dataset && cell.binding.field) {
    return `#{${cell.binding.dataset}.${cell.binding.field}}`
  }
  if (cell.kind === 'image') return '图片'
  if (cell.kind === 'qrcode') return cell.text ? `二维码 ${cell.text}` : '二维码'
  if (cell.kind === 'barcode') return cell.text ? `条码 ${cell.text}` : '条码'
  if (cell.kind === 'chart') return cell.text ? `图表 ${cell.text}` : '图表'
  return cell.text ?? ''
}

export function cellCss(cell?: Cell): Record<string, string> {
  const style = cell?.style
  const image = style?.image ? style.image.replace(/["\\]/g, '') : ''
  return {
    fontWeight: style?.bold ? '700' : '400',
    fontSize: `${style?.fontSize ?? 12}px`,
    textAlign: style?.align ?? 'left',
    verticalAlign: style?.valign === 'top' ? 'top' : style?.valign === 'bottom' ? 'bottom' : 'middle',
    whiteSpace: style?.wrap ? 'pre-wrap' : 'nowrap',
    color: style?.color || (cell?.binding ? '#1d4ed8' : '#111827'),
    background: style?.background || '',
    backgroundImage: image ? `url("${image}")` : '',
    backgroundRepeat: image ? 'no-repeat' : '',
    backgroundSize: image ? 'contain' : '',
    backgroundPosition: image ? 'center' : '',
    border: style?.border ? '1px solid #111827' : '',
  }
}

function hasStyle(style?: CellStyle) {
  return !!style && Object.values(style).some((value) => value !== undefined && value !== '')
}

function cloneCell(cell?: Cell): Cell {
  if (!cell) return {}
  return {
    text: cell.text,
    binding: cell.binding ? { ...cell.binding } : undefined,
    style: cell.style ? { ...cell.style } : undefined,
    kind: cell.kind,
    dict: cell.dict,
    rules: cell.rules?.map((rule) => ({ ...rule })),
  }
}

function isEmpty(cell: Cell) {
  return !cell.text && !cell.binding && !hasStyle(cell.style) && !cell.kind && !cell.dict && !(cell.rules && cell.rules.length)
}

export function updateCell(template: Template, r: number, c: number, updater: (cell: Cell) => Cell | null): Template {
  const next = normalizeTemplate(template)
  const cells = { ...next.cells }
  const updated = updater(cloneCell(cells[cellKey(r, c)]))
  const key = cellKey(r, c)
  if (!updated || isEmpty(updated)) delete cells[key]
  else cells[key] = updated
  return { ...next, cells }
}

export function setText(template: Template, r: number, c: number, text: string) {
  return updateCell(template, r, c, (cell) => {
    if (!text && !hasStyle(cell.style) && !cell.kind && !cell.dict) return null
    return { text: text || undefined, style: cell.style, kind: cell.kind, dict: cell.dict, rules: cell.rules }
  })
}

export function setBinding(template: Template, r: number, c: number, binding: Binding | null) {
  return updateCell(template, r, c, (cell) => {
    if (!binding) {
      if (!cell.text && !hasStyle(cell.style) && !cell.kind && !cell.dict) return null
      return { text: cell.text, style: cell.style, kind: cell.kind, dict: cell.dict, rules: cell.rules }
    }
    return { style: cell.style, binding: { ...binding }, kind: cell.kind, dict: cell.dict, rules: cell.rules }
  })
}

export function patchStyle(template: Template, range: Range, patch: Partial<CellStyle>) {
  const box = normalizeRange(range)
  let next = normalizeTemplate(template)
  for (let r = box.r1; r <= box.r2; r++) {
    for (let c = box.c1; c <= box.c2; c++) {
      if (isCovered(next.merges, r, c)) continue
      next = updateCell(next, r, c, (cell) => ({
        ...cell,
        style: { ...cell.style, ...patch },
      }))
    }
  }
  return next
}

export function clearContent(template: Template, range: Range) {
  const box = normalizeRange(range)
  let next = normalizeTemplate(template)
  for (let r = box.r1; r <= box.r2; r++) {
    for (let c = box.c1; c <= box.c2; c++) {
      if (isCovered(next.merges, r, c)) continue
      next = updateCell(next, r, c, (cell) => (hasStyle(cell.style) || cell.kind || cell.dict ? { style: cell.style, kind: cell.kind, dict: cell.dict, rules: cell.rules } : null))
    }
  }
  return next
}

export function mergeSelection(template: Template, range: Range) {
  const box = normalizeRange(range)
  const rowSpan = box.r2 - box.r1 + 1
  const colSpan = box.c2 - box.c1 + 1
  if (rowSpan === 1 && colSpan === 1) return template
  const next = normalizeTemplate(template)
  for (const merge of next.merges) {
    const overlaps = !(merge.r > box.r2 || merge.r + merge.rowSpan - 1 < box.r1 || merge.c > box.c2 || merge.c + merge.colSpan - 1 < box.c1)
    if (!overlaps) continue
    const inside = merge.r >= box.r1 && merge.c >= box.c1 && merge.r + merge.rowSpan - 1 <= box.r2 && merge.c + merge.colSpan - 1 <= box.c2
    if (!inside) throw new Error('选区与已有合并交叉，无法合并')
  }
  const merges = next.merges.filter((merge) => {
    const inside = merge.r >= box.r1 && merge.c >= box.c1 && merge.r + merge.rowSpan - 1 <= box.r2 && merge.c + merge.colSpan - 1 <= box.c2
    return !inside
  })
  merges.push({ r: box.r1, c: box.c1, rowSpan, colSpan })
  const cells = { ...next.cells }
  for (let r = box.r1; r <= box.r2; r++) {
    for (let c = box.c1; c <= box.c2; c++) {
      if (r === box.r1 && c === box.c1) continue
      delete cells[cellKey(r, c)]
    }
  }
  return { ...next, merges, cells }
}

export function unmergeSelection(template: Template, range: Range) {
  const box = normalizeRange(range)
  const next = normalizeTemplate(template)
  const merges = next.merges.filter((merge) => {
    const overlaps = !(merge.r > box.r2 || merge.r + merge.rowSpan - 1 < box.r1 || merge.c > box.c2 || merge.c + merge.colSpan - 1 < box.c1)
    return !overlaps
  })
  return { ...next, merges }
}

export function insertRow(template: Template, at: number) {
  const next = normalizeTemplate(template)
  if (next.rowCount >= MAX_ROWS) throw new Error(`最多 ${MAX_ROWS} 行`)
  const cells: Record<string, Cell> = {}
  for (const [key, cell] of Object.entries(next.cells)) {
    const [r, c] = key.split(',').map(Number)
    cells[cellKey(r >= at ? r + 1 : r, c)] = cell
  }
  const rowHeights = next.rowHeights.slice()
  rowHeights.splice(at, 0, DEFAULT_ROW_HEIGHT)
  const merges = next.merges.map((merge) => ({ ...merge }))
  for (const merge of merges) {
    if (merge.r >= at) merge.r += 1
    else if (merge.r + merge.rowSpan > at) merge.rowSpan += 1
  }
  return { ...next, rowCount: next.rowCount + 1, cells, rowHeights, merges }
}

export function deleteRow(template: Template, at: number) {
  const next = normalizeTemplate(template)
  if (next.rowCount <= 1) throw new Error('至少保留一行')
  const cells: Record<string, Cell> = {}
  for (const [key, cell] of Object.entries(next.cells)) {
    const [r, c] = key.split(',').map(Number)
    if (r === at) continue
    cells[cellKey(r > at ? r - 1 : r, c)] = cell
  }
  const rowHeights = next.rowHeights.slice()
  rowHeights.splice(at, 1)
  const merges: Merge[] = []
  for (const merge of next.merges) {
    const end = merge.r + merge.rowSpan - 1
    if (end < at) merges.push({ ...merge })
    else if (merge.r > at) merges.push({ ...merge, r: merge.r - 1 })
    else if (merge.rowSpan > 1) merges.push({ ...merge, rowSpan: merge.rowSpan - 1 })
  }
  return {
    ...next,
    rowCount: next.rowCount - 1,
    cells,
    rowHeights,
    merges: merges.filter((merge) => merge.rowSpan > 1 || merge.colSpan > 1),
  }
}

export function insertCol(template: Template, at: number) {
  const next = normalizeTemplate(template)
  if (next.colCount >= MAX_COLS) throw new Error(`最多 ${MAX_COLS} 列`)
  const cells: Record<string, Cell> = {}
  for (const [key, cell] of Object.entries(next.cells)) {
    const [r, c] = key.split(',').map(Number)
    cells[cellKey(r, c >= at ? c + 1 : c)] = cell
  }
  const colWidths = next.colWidths.slice()
  colWidths.splice(at, 0, DEFAULT_COL_WIDTH)
  const merges = next.merges.map((merge) => ({ ...merge }))
  for (const merge of merges) {
    if (merge.c >= at) merge.c += 1
    else if (merge.c + merge.colSpan > at) merge.colSpan += 1
  }
  return { ...next, colCount: next.colCount + 1, cells, colWidths, merges }
}

export function deleteCol(template: Template, at: number) {
  const next = normalizeTemplate(template)
  if (next.colCount <= 1) throw new Error('至少保留一列')
  const cells: Record<string, Cell> = {}
  for (const [key, cell] of Object.entries(next.cells)) {
    const [r, c] = key.split(',').map(Number)
    if (c === at) continue
    cells[cellKey(r, c > at ? c - 1 : c)] = cell
  }
  const colWidths = next.colWidths.slice()
  colWidths.splice(at, 1)
  const merges: Merge[] = []
  for (const merge of next.merges) {
    const end = merge.c + merge.colSpan - 1
    if (end < at) merges.push({ ...merge })
    else if (merge.c > at) merges.push({ ...merge, c: merge.c - 1 })
    else if (merge.colSpan > 1) merges.push({ ...merge, colSpan: merge.colSpan - 1 })
  }
  return {
    ...next,
    colCount: next.colCount - 1,
    cells,
    colWidths,
    merges: merges.filter((merge) => merge.rowSpan > 1 || merge.colSpan > 1),
  }
}

export function deleteRows(template: Template, r1: number, r2: number) {
  const box = normalizeRange({ r1, c1: 0, r2, c2: 0 })
  let next = normalizeTemplate(template)
  for (let r = box.r2; r >= box.r1; r--) {
    if (next.rowCount <= 1) break
    next = deleteRow(next, r)
  }
  return next
}

export function deleteCols(template: Template, c1: number, c2: number) {
  const box = normalizeRange({ r1: 0, c1, r2: 0, c2 })
  let next = normalizeTemplate(template)
  for (let c = box.c2; c >= box.c1; c--) {
    if (next.colCount <= 1) break
    next = deleteCol(next, c)
  }
  return next
}

export function setCellFields(template: Template, r: number, c: number, patch: Partial<Cell>): Template {
  return updateCell(template, r, c, (cell) => ({ ...cell, ...patch }))
}

export function setColWidth(template: Template, column: number, width: number) {
  const next = normalizeTemplate(template)
  const colWidths = next.colWidths.slice()
  colWidths[column] = Math.max(48, Math.min(480, Math.round(width)))
  return { ...next, colWidths }
}

export function setRowHeights(template: Template, r1: number, r2: number, height: number) {
  const next = normalizeTemplate(template)
  const rowHeights = next.rowHeights.slice()
  const value = Math.max(20, Math.min(200, Math.round(height)))
  for (let r = r1; r <= r2; r++) rowHeights[r] = value
  return { ...next, rowHeights }
}

export function cellIntersects(merges: Merge[], r: number, c: number, range: Range) {
  const box = normalizeRange(range)
  const merge = mergeAt(merges, r, c) ?? { r, c, rowSpan: 1, colSpan: 1 }
  const endR = merge.r + merge.rowSpan - 1
  const endC = merge.c + merge.colSpan - 1
  return !(endR < box.r1 || merge.r > box.r2 || endC < box.c1 || merge.c > box.c2)
}
