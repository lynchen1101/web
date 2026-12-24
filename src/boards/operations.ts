import type { Template } from '../types'
import { numberText, type Chart } from './assets'

const labels = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => prefix + (i + 1))
const categories = (data: string[]) => ({ type: 'category', data })
const valueAxis = { type: 'value', splitLine: { lineStyle: { color: '#edf1f6' } } }
const legend = { type: 'scroll', left: 0, right: 0, top: 0 }

function spark(values: number[]) {
  const min = Math.min(...values)
  const range = Math.max(...values) - min || 1
  return values.map((v, i) => `${80 * i / Math.max(1, values.length - 1)},${28 - (v - min) / range * 24}`).join(' ')
}

export function readOperations(template: Template) {
  const text = (r: number, c: number) => String(template.cells[`${r},${c}`]?.text ?? '').trim()
  const headers = Array.from({ length: template.colCount }, (_, c) => text(1, c))
  const column = (name: string) => headers.indexOf(name)
  const weeks = labels('W', 13).filter(key => column(key) >= 0)
  const months = labels('M', 15).filter(key => column(key) >= 0)
  const periods = [...weeks, ...months]
  const objectColumn = column('需求类型') >= 0 ? column('需求类型') : column('需求对象')
  const rows = Array.from({ length: Math.max(0, template.rowCount - 2) }, (_, i) => {
    const r = i + 2
    const project = text(r, column('项目号'))
    const type = text(r, column('计划类型'))
    const object = text(r, objectColumn)
    const group = project + type
    const kind = group.includes('合计') ? 'total' : group.includes('小计') ? 'subtotal' : object.includes('上期') ? 'prior' : 'data'
    const cells = periods.map(key => text(r, column(key)))
    const values = cells.map(cell => Number(cell.replace(/,/g, '')) || 0)
    return { project, type, object, kind, cells, values }
  }).filter(row => row.project || row.type || row.object || row.cells.some(Boolean))
  const records = rows.filter(row => row.type && ['data', 'prior'].includes(row.kind))
  const maxes = periods.map((_, i) => records.reduce((max, row) => Math.max(max, Math.abs(row.values[i])), 1))
  const find = (type: string, object: string) => records.find(r => r.type === type && r.object === object)?.values
  const gross = find('物料计划-毛需求', '电池合计-毛预测')
  const net = find('物料计划-净需求', '电池合计-净预测')
  const sop = find('主需求', 'S&OP')
  const mds = find('主计划', 'MDS')
  const keySeries = [gross, net, sop, mds]
  const w1 = weeks.indexOf('W1')
  const sumPeriod = (values?: number[]) => values?.reduce((sum, value) => sum + value, 0)
  const grossTotal = sumPeriod(gross)
  const netTotal = sumPeriod(net)
  const sopTotal = sumPeriod(sop)
  const mdsTotal = sumPeriod(mds)
  const hints = ['', grossTotal && netTotal !== undefined ? `占毛需求 ${(netTotal / grossTotal * 100).toFixed(1)}%` : '',
    '展望期合计', mdsTotal !== undefined && sopTotal !== undefined ? `与主需求差额 ${numberText(mdsTotal - sopTotal)}` : '']
  const kpis = ['毛需求', '净需求', '主需求 S&OP', '主计划 MDS'].map((label, i) => ({
    label, value: numberText(sumPeriod(keySeries[i])), hint: hints[i], points: spark(keySeries[i] ?? []),
  }))
  const detail = records.filter(r => r.kind !== 'prior' && !/合计|调整前/.test(r.object))
  const grouped = new Map<string, number[]>()
  for (const row of detail) {
    const sums = grouped.get(row.type) ?? periods.map(() => 0)
    sums.forEach((_, i) => { sums[i] += row.values[i] })
    grouped.set(row.type, sums)
  }
  const types = [...grouped.keys()]
  const sorted = [...grouped].sort((a, b) => b[1][w1] - a[1][w1])
  const heat = types.flatMap((type, y) => grouped.get(type)!.map((v, x) => [x, y, v]))
  const weeklyChart: Chart = { title: '需求走势', height: 340, option: {
    legend, xAxis: { ...categories(periods), axisLabel: { interval: 0, rotate: 35 } }, yAxis: { ...valueAxis, scale: true }, grid: { left: 8, right: 16, top: 44, bottom: 24, containLabel: true },
    series: types.map(name => ({ name, type: 'line', data: grouped.get(name), areaStyle: { opacity: 0.055 } })),
  } }
  const heatmapChart: Chart = { title: '计划类型 × 周次', height: Math.max(240, types.length * 38 + 80), option: {
    tooltip: { trigger: 'item', renderMode: 'richText' }, xAxis: categories(periods), yAxis: categories(types),
    visualMap: { min: 0, max: heat.reduce((max, cell) => Math.max(max, cell[2]), 1), orient: 'horizontal', right: 0, top: 0, inRange: { color: ['#eef4ff', '#92b5fa', '#fbd782', '#ef8a79'] } },
    series: [{ type: 'heatmap', data: heat, label: { show: true, color: '#334155', formatter: ({ value }: { value: number[] }) => numberText(value[2]) } }],
  } }
  const materialGross = new Map<string, number>()
  for (const row of detail.filter(r => r.type === '物料计划-毛需求' && r.object)) {
    materialGross.set(row.object, (materialGross.get(row.object) ?? 0) + row.values.reduce((sum, value) => sum + value, 0))
  }
  const topMaterials = [...materialGross].sort((a, b) => b[1] - a[1]).slice(0, 5)
  const charts: Chart[] = [
    { title: '毛需求构成 TOP5', option: {
      tooltip: { trigger: 'item', renderMode: 'richText' }, legend,
      series: [{ type: 'pie', radius: ['36%', '60%'], center: ['50%', '56%'], label: { formatter: '{b}\n{d}%' },
        data: topMaterials.map(([name, value]) => ({ name, value })) }],
    } },
    { title: '毛需求 / 净需求：本期与上期走势', option: {
      legend, xAxis: categories(periods), yAxis: valueAxis,
      series: [gross, find('物料计划-毛需求', '电池合计-毛预测(上期)'), net, find('物料计划-净需求', '电池合计-净预测(上期)')].map((values, i) => ({
        name: ['毛需求本期', '毛需求上期', '净需求本期', '净需求上期'][i], type: 'line', smooth: true,
        data: values?.slice(0, periods.length) ?? [], lineStyle: { type: i % 2 ? 'dashed' : 'solid' },
      })),
    } },
  ]
  return { rows, maxes, weeks, months, periods, charts, kpis, weeklyChart, heatmapChart, weeklyRows: types.map(type => ({ type, values: grouped.get(type)! })) }
}
