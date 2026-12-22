import * as echarts from 'echarts'
import type { BoardChartDef, BoardSpec } from './boardAssemblerPr'
import { mpoChartTheme } from './mpoEchartsHub'
import { waitForChartLayout } from './waitChartLayout'

const pct = (n: number) =>
  Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'

function pointValue(d: unknown) {
  return d && typeof d === 'object' && d !== null && 'value' in d ? (d as { value: number }).value : d
}

export function chartOption(chart: BoardChartDef) {
  const theme = mpoChartTheme()
  const count = chart.unit === 'count'
  const label = (v: unknown) => (count ? Number(v).toLocaleString('en-US') : String(v) + '%')
  const hasCount =
    !count &&
    chart.horizontal &&
    (chart.data || [])[0] &&
    typeof chart.data![0] === 'object' &&
    chart.data![0] !== null &&
    'count' in (chart.data![0] as object)
  const horizontal = chart.horizontal
  const category = {
    type: 'category' as const,
    data: chart.categories,
    inverse: horizontal,
    axisLabel: {
      show: !chart.hideCategoryAxis,
      color: theme.label,
      fontSize: 11,
      formatter: chart.axisCounts
        ? (value: string, index: number) =>
            value + '  ' + Number(chart.axisCounts![index] ?? 0).toLocaleString('en-US')
        : undefined,
    },
    axisLine: { lineStyle: { color: theme.axisLine } },
  }
  const value = {
    type: 'value' as const,
    min: chart.min,
    max: chart.max,
    axisLabel: { color: theme.axis, formatter: label },
    splitLine: { lineStyle: { color: theme.split } },
  }
  const palette = [theme.line, theme.barGreen, theme.barAlt, '#e07a3d']
  const series = (chart.series || [{ name: chart.name || '比率', data: chart.data, color: chart.color }]).map(
    (item, index) => {
      const color = item.color || palette[index % palette.length]
      const type = chart.type || 'line'
      return {
        name: item.name || '比率',
        type,
        smooth: type !== 'bar',
        data: item.data,
        barMaxWidth: chart.barMaxWidth || 18,
        label: horizontal
          ? {
              show: true,
              position: 'right' as const,
              color: theme.label,
              formatter: (p: { data?: unknown; value?: unknown }) =>
                pct(Number(pointValue(p.data ?? p.value))),
            }
          : undefined,
        itemStyle: { color: type === 'bar' ? theme.bar : color },
        lineStyle: { color: type === 'bar' ? theme.bar : color, width: 2 },
        areaStyle: type === 'bar' || chart.series ? undefined : { color: theme.lineArea },
      }
    },
  )
  return {
    backgroundColor: 'transparent',
    animation: true,
    animationDuration: 1000,
    animationEasing: 'cubicOut' as const,
    grid: {
      left: horizontal ? (chart.hideCategoryAxis ? 8 : chart.axisCounts ? 220 : 168) : 12,
      right: horizontal ? 56 : 24,
      top: series.length > 1 ? (chart.legendScroll || series.length > 12 ? 52 : 36) : 24,
      bottom: 8,
      containLabel: !chart.hideCategoryAxis,
    },
    legend:
      series.length > 1
        ? {
            type: (chart.legendScroll || series.length > 12 ? 'scroll' : 'plain') as 'scroll' | 'plain',
            top: 0,
            left: 'center',
            width: '92%',
            textStyle: { color: theme.axis, fontSize: 11 },
            pageIconColor: theme.axis,
            pageTextStyle: { color: theme.axis },
          }
        : undefined,
    tooltip: hasCount
      ? {
          trigger: 'axis' as const,
          formatter(params: Array<{ name: string; data: { count?: number } & { value?: number } }>) {
            const p = params[0]
            const d = p.data
            const n = d && typeof d === 'object' ? d.count : ''
            return (
              p.name +
              '<br/>料号数 ' +
              Number(n).toLocaleString('en-US') +
              '<br/>满足率 ' +
              pct(Number(pointValue(d)))
            )
          },
        }
      : { trigger: 'axis' as const, valueFormatter: (v: unknown) => label(pointValue(v)) + (count ? ' 条' : '') },
    xAxis: horizontal ? value : category,
    yAxis: horizontal ? category : value,
    series,
  }
}

function blocks(spec: BoardSpec) {
  if (spec.charts) return spec.charts
  return []
}

function veilHtml() {
  return (
    '<div class="chart-veil" aria-hidden="true"><div class="chart-veil-ring"></div>' +
    '<div class="chart-veil-text"><em>SYNC</em> · 更新图表</div></div>'
  )
}

function skelHtml(kind: 'line' | 'bar', index: number) {
  if (kind === 'bar') {
    return (
      '<div class="chart-skel" aria-hidden="true"><div class="chart-skel-axis-y"></div>' +
      '<div class="chart-skel-axis-x"></div><div class="chart-skel-hbars">' +
      '<div class="chart-skel-hbar" style="width:78%"></div>' +
      '<div class="chart-skel-hbar" style="width:62%"></div>' +
      '<div class="chart-skel-hbar" style="width:88%"></div>' +
      '<div class="chart-skel-hbar" style="width:55%"></div>' +
      '<div class="chart-skel-hbar" style="width:70%"></div>' +
      '<div class="chart-skel-hbar" style="width:48%"></div></div></div>'
    )
  }
  const gid = 'mpoSkelGrad' + index
  return (
    '<div class="chart-skel" aria-hidden="true"><div class="chart-skel-axis-y"></div>' +
    '<div class="chart-skel-axis-x"></div>' +
    '<div class="chart-skel-tick" style="left:14px;top:52px;width:28px"></div>' +
    '<div class="chart-skel-tick" style="left:14px;top:112px;width:22px"></div>' +
    '<div class="chart-skel-tick" style="left:14px;top:172px;width:26px"></div>' +
    '<div class="chart-skel-tick" style="left:14px;top:232px;width:20px"></div>' +
    '<div class="chart-skel-line"><svg viewBox="0 0 400 240" preserveAspectRatio="none" aria-hidden="true">' +
    '<defs><linearGradient id="' +
    gid +
    '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="rgba(47,107,255,0.25)"/>' +
    '<stop offset="100%" stop-color="rgba(47,107,255,0)"/></linearGradient></defs>' +
    '<path class="fill" fill="url(#' +
    gid +
    ')" d="M0,200 L40,160 L90,175 L140,120 L190,130 L240,80 L290,95 L340,60 L400,72 L400,240 L0,240 Z"/>' +
    '<path class="stroke" d="M0,200 L40,160 L90,175 L140,120 L190,130 L240,80 L290,95 L340,60 L400,72"/>' +
    '</svg></div></div>'
  )
}

function wrapChartHtml(index: number, inner: string, kind: 'line' | 'bar') {
  return (
    '<div class="chart-wrap mpo-chart-wrap" data-chart-wrap="' +
    index +
    '">' +
    inner +
    skelHtml(kind, index) +
    veilHtml() +
    '</div>'
  )
}

function topsHtml(spec: BoardSpec) {
  const tops = (spec.tops || [])
    .map(
      (item, i) =>
        '<span><em>' +
        (i + 1) +
        '</em> ' +
        item.name +
        ' <b>' +
        (item.value == null ? '—' : pct(item.value)) +
        '</b></span>',
    )
    .join('')
  if (!tops) return ''
  return (
    '<div class="top-block' +
    (spec.topDash ? ' dash' : '') +
    '">' +
    (spec.topLabel ? '<div class="top-label">' + spec.topLabel + '</div>' : '') +
    '<div class="' +
    (spec.topStack ? 'top-stack' : 'tops') +
    '">' +
    tops +
    '</div></div>'
  )
}

function chartInnerHtml(block: NonNullable<BoardSpec['charts']>[number], index: number) {
  if (!block.chart) return ''
  const kind: 'line' | 'bar' = block.chart.type === 'bar' || block.chart.horizontal ? 'bar' : 'line'
  if (block.table && block.chart) {
    return wrapChartHtml(
      index,
      '<div class="fulfill-split"><table class="detail-table fulfill-meta"><thead><tr>' +
        block.table.headers.map((head) => '<th>' + head + '</th>').join('') +
        '</tr></thead><tbody>' +
        block.table.rows
          .map(
            (row) =>
              '<tr><td>' +
              row[0] +
              '</td><td class="num">' +
              Number(row[1]).toLocaleString('en-US') +
              '</td></tr>',
          )
          .join('') +
        '</tbody></table><div class="fulfill-chart"><div class="chart" data-chart-id="' +
        index +
        '"></div></div></div>',
      kind,
    )
  }
  const inner = block.chart.scrollable
    ? '<div class="chart-scroll"><div class="chart" data-chart-id="' + index + '"></div></div>'
    : '<div class="chart" data-chart-id="' + index + '"></div>'
  return wrapChartHtml(index, inner, kind)
}

function applyChartLayout(el: HTMLElement, ch: BoardChartDef) {
  const n = ch.categories?.length || 0
  if (ch.scrollable && ch.horizontal && n) {
    const visible = ch.visibleRows || 11
    const rh = ch.rowHeight || 32
    const wrap = el.parentElement
    if (wrap) wrap.style.maxHeight = visible * rh + 28 + 'px'
    el.style.height = n * rh + 24 + 'px'
  } else if (ch.rowHeight && n) {
    el.style.height = Math.max(280, n * ch.rowHeight + 40) + 'px'
  } else if (ch.legendScroll && (ch.series?.length || 0) > 8) {
    el.style.height = '360px'
  }
}

function applyHead(root: HTMLElement, spec: BoardSpec) {
  const val = root.querySelector('.topbar .value')
  const metaEl = root.querySelector('.topbar .meta')
  const titleEl = root.querySelector('.topbar > span:first-child')
  if (val) val.textContent = spec.kpi
  if (metaEl) metaEl.textContent = spec.meta || ''
  if (titleEl) titleEl.textContent = spec.title
  const topBlock = root.querySelector('.top-block')
  const nextTops = topsHtml(spec)
  if (topBlock && nextTops) {
    topBlock.outerHTML = nextTops
  }
  const panels = [...root.querySelectorAll(':scope > section.panel')].slice(1)
  blocks(spec).forEach((block, index) => {
    const panel = panels[index]
    if (!panel) return
    const head = panel.querySelector('.block-head')
    if (head && (block.title || block.tools)) {
      head.innerHTML = (block.title ? '<h2>' + block.title + '</h2>' : '') + (block.tools || '')
    }
  })
}

export type MountedBoard = {
  dispose: () => void
  /** 等 DOM 内全部图表初始化完成 */
  whenReady: () => Promise<void>
  update: (spec: BoardSpec) => Promise<void>
}

/** 在 root 内渲染看板 HTML 并初始化 ECharts */
export function mountBoard(root: HTMLElement, spec: BoardSpec): MountedBoard {
  const instances: echarts.ECharts[] = []
  let initGen = 0
  let readyChain: Promise<void> = Promise.resolve()

  function paintHtml(next: BoardSpec) {
    const head = topsHtml(next)
    const body =
      blocks(next)
        .map((block, index) => {
          const rules = (block.rules || []).map((line) => '<div>' + line + '</div>').join('')
          const rulesHtml = rules
            ? '<div class="rules"><div class="rules-head"><b>' +
              (block.rulesLabel || '指标规则') +
              '</b></div>' +
              rules +
              '</div>'
            : ''
          return (
            '<section class="panel">' +
            (block.title || block.tools
              ? '<div class="block-head">' +
                (block.title ? '<h2>' + block.title + '</h2>' : '') +
                (block.tools || '') +
                '</div>'
              : '') +
            (block.sub ? '<p class="sub' + (block.subLine ? ' split' : '') + '">' + block.sub + '</p>' : '') +
            (block.rulesTitle
              ? '<div class="rules-title"><h2>' +
                block.rulesTitle +
                '</h2>' +
                (block.rulesMeta ? '<span>' + block.rulesMeta + '</span>' : '') +
                '</div>'
              : '') +
            (block.rulesLine ? '<div class="rule-line"></div>' : '') +
            rulesHtml +
            (block.chartLabel
              ? '<div class="rules-title"><h2>' +
                block.chartLabel +
                '</h2>' +
                (block.chartMeta ? '<span>' + block.chartMeta + '</span>' : '') +
                '</div>'
              : '') +
            chartInnerHtml(block, index) +
            (block.rows || [])
              .map(
                (row) =>
                  '<div class="rank"><span>' +
                  row.name +
                  '</span><span>' +
                  row.count +
                  '</span><span><i style="width:' +
                  Math.max(0, Math.min(100, row.rate)) +
                  '%;background:' +
                  row.color +
                  '"></i></span><b>' +
                  pct(row.rate) +
                  '</b></div>',
              )
              .join('') +
            '</section>'
          )
        })
        .join('') || '<section class="panel"><p class="note">' + (next.empty || '暂无数据') + '</p></section>'

    root.innerHTML =
      '<section class="panel"><div class="topbar"><span>' +
      next.title +
      '</span><div class="center">' +
      (next.hideStatus ? '' : '<span class="status">正常</span>') +
      '<span class="value">' +
      next.kpi +
      '</span></div><span class="meta">' +
      (next.meta || '') +
      '</span></div>' +
      head +
      '</section>' +
      body
  }

  async function runInitCharts(next: BoardSpec) {
    const gen = ++initGen
    instances.forEach((c) => c.dispose())
    instances.length = 0
    for (const [index, block] of blocks(next).entries()) {
      if (gen !== initGen) return
      if (!block.chart) continue
      const el = root.querySelector(`[data-chart-id="${index}"]`) as HTMLElement | null
      if (!el) continue
      applyChartLayout(el, block.chart)
      if (!(await waitForChartLayout(el))) continue
      const chart = echarts.init(el)
      chart.setOption(chartOption(block.chart))
      instances.push(chart)
      chart.resize()
      el.closest('.chart-wrap')?.classList.add('chart-ready')
    }
  }

  function scheduleInit(next: BoardSpec) {
    readyChain = readyChain.then(() => runInitCharts(next))
    return readyChain
  }

  function updateCharts(next: BoardSpec) {
    let i = 0
    blocks(next).forEach((block) => {
      if (!block.chart) return
      const chart = instances[i]
      i += 1
      if (!chart) return
      const el = chart.getDom()
      applyChartLayout(el, block.chart)
      chart.setOption(chartOption(block.chart), true)
      chart.resize()
    })
  }

  paintHtml(spec)
  void scheduleInit(spec)

  return {
    whenReady: () => readyChain,
    dispose: () => {
      initGen++
      instances.forEach((c) => c.dispose())
      instances.length = 0
    },
    update: async (next) => {
      const want = blocks(next).filter((b) => b.chart).length
      if (want !== instances.length || instances.length === 0) {
        paintHtml(next)
        await scheduleInit(next)
        return
      }
      applyHead(root, next)
      updateCharts(next)
    },
  }
}
