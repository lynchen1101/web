export function downloadCsvFile(filename: string, header: string[], rows: (string | number)[][]) {
  const escape = (cell: string | number) => `"${String(cell ?? '').replace(/"/g, '""')}"`
  const lines = [header.map(escape).join(','), ...rows.map((row) => row.map(escape).join(','))]
  const blob = new Blob([`﻿${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
