/** /material 浅色壳下图表坐标与序列样式，对齐 MPS */
export function mpoChartTheme() {
  const hub = typeof document !== 'undefined' && document.querySelector('.mpo-material-hub')
  if (!hub) {
    return {
      axis: '#8c9ab5',
      split: 'rgba(140, 154, 181, 0.15)',
      axisLine: 'rgba(140, 154, 181, 0.25)',
      line: '#4da3ff',
      lineArea: 'rgba(77, 163, 255, 0.18)',
      bar: '#507ff7',
      barAlt: '#f0a030',
      barGreen: '#20a682',
      label: '#8c9ab5',
    }
  }
  return {
    axis: '#64748b',
    split: '#e6e9f0',
    axisLine: '#cbd5e1',
    line: '#507ff7',
    lineArea: 'rgba(80, 127, 247, 0.12)',
    bar: '#507ff7',
    barAlt: '#507ff7',
    barGreen: '#20a682',
    label: '#475569',
  }
}

/** 折线 / 柱图坐标轴与序列常用字段 */
export function mpoEchartsBase() {
  const t = mpoChartTheme()
  return {
    axisLabel: { color: t.axis, fontSize: 11 },
    axisLine: { lineStyle: { color: t.axisLine } },
    splitLine: { lineStyle: { color: t.split } },
    line: t.line,
    lineArea: t.lineArea,
    bar: t.bar,
    label: t.label,
  }
}