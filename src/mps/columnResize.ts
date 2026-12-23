interface TableResizeState {
  table: HTMLTableElement
  headerRow: HTMLTableRowElement
  cols: HTMLTableColElement[]
  widths: number[]
  originalWidths: number[]
}

const states = new WeakMap<HTMLTableElement, TableResizeState>()
const MIN_COLUMN_WIDTH = 48

function ensureHandles(table: HTMLTableElement) {
  const head = table.tHead?.rows[0]
  if (!head || head.cells.length < 2) return
  for (const cell of Array.from(head.cells)) {
    if (getComputedStyle(cell).position === 'static') {
      cell.style.position = 'relative'
    }
    if (!cell.querySelector(':scope > .mps-col-resizer')) {
      const handle = document.createElement('span')
      handle.className = 'mps-col-resizer'
      handle.setAttribute('aria-hidden', 'true')
      handle.title = '拖动调整列宽，双击恢复默认'
      cell.appendChild(handle)
    }
  }
}


function getTableKey(table: HTMLTableElement) {
  const head = table.tHead?.rows[0]
  if (!head) return ''
  const labels = Array.from(head.cells)
    .map((cell) => (cell.textContent ?? '').replace(/[▾▲▼]/g, '').trim())
    .join('|')
  return `mps-col-widths:${table.className}:${labels}`.slice(0, 240)
}

function loadSavedWidths(table: HTMLTableElement, count: number): number[] | null {
  try {
    const key = getTableKey(table)
    if (!key) return null
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length !== count) return null
    const widths = parsed.map((value) => Number(value))
    if (widths.some((value) => !Number.isFinite(value) || value < MIN_COLUMN_WIDTH)) return null
    return widths.map((value) => Math.round(value))
  } catch {
    return null
  }
}

function saveWidths(state: TableResizeState) {
  try {
    const key = getTableKey(state.table)
    if (key) window.localStorage.setItem(key, JSON.stringify(state.widths))
  } catch {
    // ignore storage failures (private mode / quota)
  }
}

function updateStickyOffsets(state: TableResizeState) {
  const headerCells = Array.from(state.headerRow.cells)
  const stickyFlags = headerCells.map((cell) => {
    const style = getComputedStyle(cell)
    return style.position === 'sticky' && style.left !== 'auto'
  })
  const stickyCount = stickyFlags.filter(Boolean).length
  if (!stickyCount) return

  let left = 0
  headerCells.forEach((cell, index) => {
    if (stickyFlags[index]) cell.style.left = `${left}px`
    left += state.widths[index] ?? 0
  })

  if (stickyCount > 1) {
    const body = state.table.tBodies[0]
    if (!body || state.table.querySelector('tbody td[rowspan], tbody td[colspan]')) return
    for (const row of Array.from(body.rows)) {
      let rowLeft = 0
      Array.from(row.cells).forEach((cell, index) => {
        if (stickyFlags[index]) cell.style.left = `${rowLeft}px`
        rowLeft += state.widths[index] ?? 0
      })
    }
  }
}

function updateTableWidth(state: TableResizeState) {
  const total = state.widths.reduce((sum, value) => sum + value, 0)
  state.table.style.width = `${total}px`
  state.table.style.minWidth = `${total}px`
}

function initResize(table: HTMLTableElement, preferredWidths?: number[] | null): TableResizeState | null {
  const head = table.tHead?.rows[0]
  if (!head) return null
  const cells = Array.from(head.cells)
  if (!cells.length) return null

  const measured = cells.map((cell) => Math.round(cell.getBoundingClientRect().width))
  if (measured.some((width) => width <= 0)) return null
  const originalWidths = [...measured]
  const widths =
    preferredWidths && preferredWidths.length === cells.length
      ? preferredWidths.map((width) => Math.max(MIN_COLUMN_WIDTH, Math.round(width)))
      : measured

  let colgroup = table.querySelector(':scope > colgroup')
  const existingCols = colgroup ? Array.from(colgroup.querySelectorAll(':scope > col')) : []
  let cols: HTMLTableColElement[]
  if (colgroup && existingCols.length === cells.length) {
    cols = existingCols as HTMLTableColElement[]
  } else {
    if (colgroup) colgroup.remove()
    colgroup = document.createElement('colgroup')
    cols = cells.map(() => {
      const col = document.createElement('col')
      colgroup!.appendChild(col)
      return col
    })
    table.insertBefore(colgroup, table.firstChild)
  }

  widths.forEach((width, index) => {
    cols[index].style.width = `${width}px`
  })
  table.style.tableLayout = 'fixed'
  updateTableWidth({ table, headerRow: head, cols, widths, originalWidths })

  const state: TableResizeState = {
    table,
    headerRow: head,
    cols,
    widths,
    originalWidths,
  }
  states.set(table, state)
  updateStickyOffsets(state)
  return state
}

export function initColumnResize(root: HTMLElement): () => void {
  let rafId = 0

  const scan = () => {
    root.querySelectorAll('table.mps-table').forEach((tableEl) => {
      const table = tableEl as HTMLTableElement
      ensureHandles(table)
      if (!states.has(table)) {
        const head = table.tHead?.rows[0]
        const saved = head ? loadSavedWidths(table, head.cells.length) : null
        if (saved) initResize(table, saved)
      }
    })
  }

  const scheduleScan = () => {
    if (rafId) return
    rafId = window.requestAnimationFrame(() => {
      rafId = 0
      scan()
    })
  }

  const onPointerDown = (event: PointerEvent) => {
    const target = event.target as Element | null
    const handle = target?.closest('.mps-col-resizer') as HTMLElement | null
    if (!handle) return
    const th = handle.closest('th') as HTMLTableCellElement | null
    const table = handle.closest('table') as HTMLTableElement | null
    if (!th || !table) return
    event.preventDefault()
    event.stopPropagation()

    let state = states.get(table)
    if (!state) {
      state = initResize(table) ?? undefined
    }
    if (!state) return
    const resolved = state
    const headerCells = Array.from(resolved.headerRow.cells)
    const index = headerCells.indexOf(th)
    if (index < 0 || index >= resolved.cols.length) return

    const startX = event.clientX
    const startWidth = resolved.widths[index]
    document.body.classList.add('mps-col-resizing')

    const onMove = (moveEvent: PointerEvent) => {
      const next = Math.max(MIN_COLUMN_WIDTH, Math.round(startWidth + (moveEvent.clientX - startX)))
      resolved.widths[index] = next
      resolved.cols[index].style.width = `${next}px`
      updateTableWidth(resolved)
      updateStickyOffsets(resolved)
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      document.body.classList.remove('mps-col-resizing')
      saveWidths(resolved)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const onDoubleClick = (event: MouseEvent) => {
    const target = event.target as Element | null
    const handle = target?.closest('.mps-col-resizer') as HTMLElement | null
    if (!handle) return
    const th = handle.closest('th') as HTMLTableCellElement | null
    const table = handle.closest('table') as HTMLTableElement | null
    if (!th || !table) return
    const state = states.get(table)
    if (!state) return
    const index = Array.from(state.headerRow.cells).indexOf(th)
    if (index < 0 || index >= state.cols.length) return
    event.preventDefault()
    state.widths[index] = state.originalWidths[index]
    state.cols[index].style.width = `${state.originalWidths[index]}px`
    updateTableWidth(state)
    updateStickyOffsets(state)
    saveWidths(state)
  }

  root.addEventListener('pointerdown', onPointerDown)
  root.addEventListener('dblclick', onDoubleClick)

  const observer = new MutationObserver(() => scheduleScan())
  observer.observe(root, { childList: true, subtree: true })

  scan()

  return () => {
    if (rafId) window.cancelAnimationFrame(rafId)
    observer.disconnect()
    root.removeEventListener('pointerdown', onPointerDown)
    root.removeEventListener('dblclick', onDoubleClick)
    document.body.classList.remove('mps-col-resizing')
  }
}
