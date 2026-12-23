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
  const weeks = labels('W', 9).filter(key => column(key) >= 0)
  const months = labels('M', 6).filter(key => column(key) >= 0)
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
  const hints = ['电池合计', gross?.[w1] && net ? `占毛需求 ${(net[w1] / gross[w1] * 100).toFixed(1)}%` : '',
    '本期', mds && sop && w1 >= 0 ? `与主需求差额 ${numberText(mds[w1] - sop[w1])}` : '']
  const kpis = ['W1 毛需求', 'W1 净需求', 'W1 主需求 S&OP', 'W1 主计划 MDS'].map((label, i) => ({
    label, value: numberText(keySeries[i]?.[w1]), hint: hints[i], points: spark(keySeries[i]?.slice(0, weeks.length) ?? []),
  }))
  const detail = records.filter(r => r.kind !== 'prior' && !/合计|调整前/.test(r.object))
  const grouped = new Map<string, number[]>()
  for (const row of detail) {
    const sums = grouped.get(row.type) ?? weeks.map(() => 0)
    sums.forEach((_, i) => { sums[i] += row.values[i] })
    grouped.set(row.type, sums)
  }
  const types = [...grouped.keys()]
  const sorted = [...grouped].sort((a, b) => b[1][w1] - a[1][w1])
  const heat = types.flatMap((type, y) => grouped.get(type)!.map((v, x) => [x, y, v]))
  const charts: Chart[] = [
    { title: '周需求走势', option: {
      legend, xAxis: categories(weeks), yAxis: { ...valueAxis, scale: true },
      series: types.map(name => ({ name, type: 'line', data: grouped.get(name), areaStyle: { opacity: 0.055 } })),
    } },
    { title: '各计划类型 W1 需求', option: {
      xAxis: { ...categories(sorted.map(([type]) => type)), axisLabel: { rotate: 24, fontSize: 10 } }, yAxis: valueAxis,
      series: [{ type: 'bar', barMaxWidth: 34, data: sorted.map(([, values]) => values[w1]), itemStyle: { borderRadius: [4,4,0,0] }, label: { show: true, position: 'top' } }],
    } },
    { title: '月度关键口径对比', option: {
      legend, xAxis: categories(months), yAxis: valueAxis,
      series: ['毛需求合计', '净需求合计', 'S&OP', 'MDS'].map((name, i) => ({
        name, type: 'bar', barMaxWidth: 22, data: keySeries[i]?.slice(weeks.length) ?? [],
      })),
    } },
    { title: 'W1 毛需求构成', option: {
      tooltip: { trigger: 'item', renderMode: 'richText' }, legend,
      series: [{ type: 'pie', radius: ['36%', '60%'], center: ['50%', '56%'], label: { formatter: '{b}\n{d}%' },
        data: detail.filter(r => r.type === '物料计划-毛需求').map(r => ({ name: r.object, value: r.values[w1] })) }],
    } },
    { title: '计划类型 × 周次', height: Math.max(240, types.length * 38 + 80), option: {
      tooltip: { trigger: 'item', renderMode: 'richText' }, xAxis: categories(weeks), yAxis: categories(types),
      visualMap: { min: 0, max: heat.reduce((max, cell) => Math.max(max, cell[2]), 1), orient: 'horizontal', right: 0, top: 0, inRange: { color: ['#eef4ff', '#92b5fa', '#fbd782', '#ef8a79'] } },
      series: [{ type: 'heatmap', data: heat, label: { show: true, color: '#334155', formatter: ({ value }: { value: number[] }) => numberText(value[2]) } }],
    } },
    { title: '毛需求 / 净需求：本期与上期周走势', option: {
      legend, xAxis: categories(weeks), yAxis: valueAxis,
      series: [gross, find('物料计划-毛需求', '电池合计-毛预测(上期)'), net, find('物料计划-净需求', '电池合计-净预测(上期)')].map((values, i) => ({
        name: ['毛需求本期', '毛需求上期', '净需求本期', '净需求上期'][i], type: 'line', smooth: true,
        data: values?.slice(0, weeks.length) ?? [], lineStyle: { type: i % 2 ? 'dashed' : 'solid' },
      })),
    } },
  ]
  return { rows, maxes, weeks, months, periods, charts, kpis }
}
