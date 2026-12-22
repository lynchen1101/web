import { numberText, type Chart } from './assets'

export const tabs = {
  completion: '完工率看板', kitting: '齐套运营看板', change: '加工计划变革进展看板',
  wip: '在制工单执行监控', unfinished: '未完工工单分析看板',
}
export type Tab = keyof typeof tabs
export type Attrs = Record<string, unknown>
export interface Row {
  grain: string
  series_key: string
  bucket_key: string
  metric_num: number | null
  metric_num2: number | null
  metric_text: string
  attrs: Attrs
  sort_no: number
  organization_code?: string
}
export function normalize(records: Attrs[]) {
  return records.map(record => {
    let attrs = record.attrs
    if (typeof attrs === 'string') {
      try { attrs = JSON.parse(attrs) } catch { attrs = {} }
    }
    return { ...record, attrs: attrs && typeof attrs === 'object' ? attrs : {} } as Row
  }).sort((a, b) => (a.sort_no || 0) - (b.sort_no || 0))
}

type Field = [key: string, label: string, attr?: string]
const filters: Record<Tab, Field[]> = {
  completion: [['organization_code','组织 CODE','org'],['planner','计划员 AD']],
  kitting: [['organization_code','组织 CODE','org'],['planner','计划员 AD'],['wo_type','工单类型','woType'],
    ['done_status','完工状态','done'],['feed_status','投料状态','feed'],['overdue_flag','是否过期','overdue']],
  change: [['org_year','组织/年','orgYear'],['project','项目'],['factory','工厂']],
  wip: [['planning_period_code','期次','period'],['factory','工厂'],['project','项目']],
  unfinished: [['factory','工厂'],['project','项目'],['wo_type','工单类型','woType'],['wo_subtype','工单小类','woSubtype'],
    ['status','状态'],['planner_code','计划员','planner'],['plan_group','加工计划小组','group']],
}
export function filterOptions(tab: Tab, rows: Row[]) {
  return filters[tab].map(([key, label, attr = key]) => {
    const values = new Set<string>()
    if (key === 'scheme') ['T齐套率','T+1齐套'].forEach(v => values.add(v))
    if (key === 'kit_type') values.add('全量物料')
    if (key === 'planning_period_code') values.add('D-202612090001')
    for (const row of rows) {
      let value = row.attrs[attr]
      if (key === 'organization_code') value ||= row.attrs.org || row.organization_code
      if (row.grain === 'heat' && row.series_key === attr) value = row.metric_text
      if (row.grain === 'stack' && key === 'factory') value = row.bucket_key
      if (value != null && value !== '' && value !== '合计' && value !== '全部') values.add(String(value))
    }
    return { key, label, options: [...values] }
  })
}

const metrics: Record<Tab, Field[]> = {
  completion: [['wo_count','工单个数完工率','%'],['wo_qty','工单数量完工率','%'],['total','工单总数']],
  kitting: [['total','工单总数'],['kit_qty','齐套数'],['kit_rate','齐套率','%'],['overdue','过期工单'],['done','已完工']],
  change: [],
  wip: [['open_days','在制工单日数'],['fg_qty','制成品数量合计'],['start_overdue','开工过期'],['done_overdue','完工过期']],
  unfinished: [['open','未完工工单份数'],['overdue','过期工单数'],['overdue_unfed','过期未开工'],['week_open','本周未完工'],['factories','覆盖工厂数']],
}
export const columns: Record<Tab, Field[]> = {
  completion: [['org','组织 CODE'],['wo','工单号'],['item','装配件编码'],['planner','计划员 AD'],
    ['qty','工单数量'],['done','已完工数量'],['status','工单状态'],['planEnd','计划完工日期'],['finish','完工时间']],
  kitting: [['org','组织 CODE'],['wo','工单号'],['item','装配件编码'],['planner','计划员 AD'],['woType','工单类型'],
    ['done','完工状态'],['feed','投料状态'],['overdue','是否过期'],['kit','齐套状态'],['planEnd','计划完工日期']],
  change: [],
  wip: [['factory','工厂'],['project','项目'],['metric','指标'],['total','总数'],['s1','延期1天'],['s2','延期2天'],['s3','延期3天'],
    ['s3p','延期大于3天'],['sUnlisted','未列期数'],['f0','未完工数量'],['f1','延期1天'],['f2','延期2天'],['f3','延期3天'],['f3p','延期大于3天'],['fUnlisted','未列期数']],
  unfinished: [['factory','工厂'],['open','未完工'],['overdueTotal','已过期'],['odPartial','部分完工'],['odFed','已投料'],['odUnfed','未投料'],
    ['w0Partial','本周部分'],['w0Fed','本周已投料'],['w0Unfed','本周未投料'],['w1Partial','W1部分'],['w1Fed','W1已投料'],['w1Unfed','W1未投料'],
    ['w2Partial','W2部分'],['w2Fed','W2已投料'],['w2Unfed','W2未投料']],
}

export function processSummary(tab: Tab, rows: Row[]) {
  const of = (grain: string, series?: string) => rows.filter(row => row.grain === grain && (!series || row.series_key === series))
  const kpi = new Map(of('kpi').map(row => [row.bucket_key, row]))
  const cards = metrics[tab].map(([key, label, unit]) => {
    const row = kpi.get(key)
    const value = row?.metric_num == null ? '—' : numberText(row.metric_num) + (unit ?? '')
    const hint = tab === 'completion' && unit && row ? `${numberText(row.metric_num2)} / ${numberText(row.metric_text)}` : row?.attrs.sub
    return { label: tab === 'wip' && row?.metric_text || label, value, hint }
  })
  const charts: Chart[] = []
  const category = (items: Row[]) => ({ type: 'category', data: items.map(row => row.bucket_key) })
  const values = (items: Row[]) => items.map(row => row.metric_num)
  const percent = { type: 'value', max: 100, axisLabel: { formatter: '{value}%' } }
  const legend = { type: 'scroll', top: 0 }
  if (tab === 'completion') {
    const count = of('trend','count_rate')
    if (count.length) charts.push({ title:'完工率趋势（累计）', option: {
      legend, xAxis: category(count), yAxis: { type:'value', axisLabel: { formatter: '{value}%' } },
      series: [
        { name:'工单个数完工率', type:'line', smooth:true, data:values(count) },
        { name:'工单数量完工率', type:'line', smooth:true, data:values(of('trend','qty_rate')) },
      ],
    } })
  }
  if (tab === 'wip') {
    for (const name of ['开工执行','完工执行']) {
      const points = of('overdue_bar', name)
      if (points.length) charts.push({ title:`${name} · 过期工单`, option: {
        xAxis:category(points), yAxis:{ type:'value' }, series:[{ type:'bar', barMaxWidth:36, data:values(points) }],
      } })
    }
  }
  if (tab === 'unfinished') {
    const names = [...new Set(of('stack').map(r => r.bucket_key))].reverse()
    const series = ['过期部分完工','过期未完工'].map(name => {
      const lookup = new Map(of('stack',name).map(row => [row.bucket_key, row.metric_num]))
      return { name, type:'bar', stack:'工单', barMaxWidth:24, data:names.map(key => Number(lookup.get(key) ?? 0)) }
    })
    if (names.length) charts.push({ title:'各工厂过期工单', option: {
      legend, xAxis:{ type:'value' }, yAxis:{ type:'category', data:names },
      series:[series[0], { ...series[1], label:{ show:true, position:'right', formatter:({ dataIndex:i }: { dataIndex:number }) => numberText(series[0].data[i] + series[1].data[i]) } }],
    } })
    const buckets = of('bucket_bar')
    if (buckets.length) charts.push({ title:'过期时长分布', option:{
      xAxis:category(buckets), yAxis:{ type:'value' }, series:[{ type:'bar', data:values(buckets), barMaxWidth:40 }],
    } })
  }
  if (tab === 'kitting') {
    for (const title of ['工单类型分布','完工状态分布','投料状态分布','是否过期分布','齐套 / 不齐套']) {
      const slices = of('donut',title)
      if (slices.length) charts.push({ title, height:220, option:{
        tooltip:{ trigger:'item', renderMode:'richText' }, series:[{ type:'pie', radius:['42%','65%'],
          label:{ formatter:'{b}\n{c}%' }, data:slices.map(r => ({ name:r.bucket_key, value:r.metric_num })) }],
      } })
    }
    for (const history of [false, true]) {
      const bars = history ? 'history' : 'task_bar'
      const points = of(bars,'工单量')
      if (points.length) charts.push({ title:history ? '历史齐套趋势' : '工单齐套情况', option:{
        legend, xAxis:category(points), yAxis:[{ type:'value' }, percent],
        series:[
          { name:'工单量', type:'bar', data:values(points) },
          { name:'缺料量', type:'bar', data:values(of(bars,'缺料量')) },
          { name:'齐套率', type:'line', yAxisIndex:1, data:values(of(history ? 'history' : 'task_line','齐套率')) },
        ],
      } })
    }
    for (const [key,title] of [['factory','工厂'],['planner','计划员'],['project','项目']]) {
      const points = of('bar_h',key).reverse()
      if (points.length) charts.push({ title:`${title}齐套率`, height:Math.max(260, points.length*24+40), option:{
        xAxis:percent, yAxis:category(points),
        tooltip:{ trigger:'item', renderMode:'richText', formatter:({dataIndex:i}: {dataIndex:number}) => `${points[i].bucket_key} ${points[i].metric_num}% · 工单数 ${numberText(points[i].metric_num2)}` },
        series:[{ type:'bar', barMaxWidth:14, data:values(points), label:{ show:true, position:'insideRight', formatter:'{c}%' } }],
      } })
    }
  }
  const detail = of(tab === 'completion' ? 'table_row' : tab === 'kitting' ? 'detail' : 'matrix').map(row => row.attrs)
  return { cards, charts, detail, total:of('detail_total')[0] }
}
