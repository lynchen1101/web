(function () {
  if (new URLSearchParams(location.search).has("embed")) document.documentElement.classList.add("embed");
  const pct = (n) =>
    Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%";

  function pointValue(d) {
    return d && typeof d === "object" ? d.value : d;
  }

  function chartOption(chart) {
    const count = chart.unit === "count";
    const label = (v) => (count ? Number(v).toLocaleString("en-US") : v + "%");
    const hasCount = !count && chart.horizontal && (chart.data || [])[0] && typeof chart.data[0] === "object" && chart.data[0].count != null;
    const horizontal = chart.horizontal;
    const category = {
      type: "category",
      data: chart.categories,
      inverse: horizontal,
      axisLabel: {
        show: !chart.hideCategoryAxis,
        color: "#64748b",
        fontSize: 11,
        formatter: chart.axisCounts
          ? (value, index) => value + "  " + Number(chart.axisCounts[index] ?? 0).toLocaleString("en-US")
          : undefined
      },
      axisLine: { lineStyle: { color: "rgba(140,154,181,0.25)" } }
    };
    const value = {
      type: "value",
      min: chart.min,
      max: chart.max,
      axisLabel: { color: "#64748b", formatter: label },
      splitLine: { lineStyle: { color: "rgba(140,154,181,0.15)" } }
    };
    const palette = ["#507ff7", "#20a682", "#f0a030", "#e07a3d"];
    const series = (chart.series || [{ name: chart.name || "比率", data: chart.data, color: chart.color }]).map((item, index) => {
      const color = item.color || palette[index % palette.length];
      const type = chart.type || "line";
      return {
        name: item.name || "比率",
        type,
        smooth: type !== "bar",
        data: item.data,
        barMaxWidth: chart.barMaxWidth || 18,
        label: horizontal
          ? { show: true, position: "right", color: "#64748b", formatter: (p) => pct(pointValue(p.data ?? p.value)) }
          : undefined,
        itemStyle: { color },
        lineStyle: { color, width: 2 },
        areaStyle: type === "bar" || chart.series ? undefined : { color: "rgba(77,163,255,0.18)" }
      };
    });
    return {
      backgroundColor: "transparent",
      animation: true,
      animationDuration: 1000,
      animationEasing: "cubicOut",
      grid: {
        left: horizontal ? (chart.hideCategoryAxis ? 8 : chart.axisCounts ? 220 : 168) : 12,
        right: horizontal ? 56 : 24,
        top: series.length > 1 ? (chart.legendScroll || series.length > 12 ? 52 : 36) : 24,
        bottom: 8,
        containLabel: !chart.hideCategoryAxis
      },
      legend:
        series.length > 1
          ? {
              type: (chart.legendScroll || series.length > 12) ? "scroll" : "plain",
              top: 0,
              left: "center",
              width: "92%",
              textStyle: { color: "#8c9ab5", fontSize: 11 },
              pageIconColor: "#8c9ab5",
              pageTextStyle: { color: "#8c9ab5" }
            }
          : undefined,
      tooltip: hasCount
        ? {
            trigger: "axis",
            formatter(params) {
              const p = params[0];
              const d = p.data;
              const n = d && typeof d === "object" ? d.count : "";
              return p.name + "<br/>料号数 " + Number(n).toLocaleString("en-US") + "<br/>满足率 " + pct(pointValue(d));
            }
          }
        : { trigger: "axis", valueFormatter: (v) => label(pointValue(v)) + (count ? " 条" : "") },
      xAxis: horizontal ? value : category,
      yAxis: horizontal ? category : value,
      series
    };
  }

  function blocks(spec) {
    if (spec.charts) return spec.charts;
    if (!spec.chart && !spec.rows) return [];
    return [{ title: spec.chartTitle || spec.title, sub: spec.sub, rules: spec.rules, chart: spec.chart, rows: spec.rows, tools: spec.tools }];
  }

  function mount(spec) {
    const tops = (spec.tops || [])
      .map((item, i) => "<span><em>" + (i + 1) + "</em> " + item.name + " <b>" + (item.value == null ? "—" : pct(item.value)) + "</b></span>")
      .join("");
    const head = tops
      ? '<div class="top-block' + (spec.topDash ? " dash" : "") + '">' +
        (spec.topLabel ? '<div class="top-label">' + spec.topLabel + "</div>" : "") +
        '<div class="' + (spec.topStack ? "top-stack" : "tops") + '">' + tops + "</div></div>"
      : "";
    const body = blocks(spec).map((block, index) => {
      const rules = (block.rules || []).map((line) => "<div>" + line + "</div>").join("");
      const rulesHtml = rules
        ? '<div class="rules"><div class="rules-head"><b>' + (block.rulesLabel || "指标规则") + "</b></div>" + rules + "</div>"
        : "";
      return '<section class="panel">' +
        (block.title || block.tools
          ? '<div class="block-head">' + (block.title ? "<h2>" + block.title + "</h2>" : "") + (block.tools || "") + "</div>"
          : "") +
        (block.sub ? '<p class="sub' + (block.subLine ? " split" : "") + '">' + block.sub + "</p>" : "") +
        (block.rulesTitle
          ? '<div class="rules-title"><h2>' + block.rulesTitle + "</h2>" +
            (block.rulesMeta ? "<span>" + block.rulesMeta + "</span>" : "") + "</div>"
          : "") +
        (block.rulesLine ? '<div class="rule-line"></div>' : "") +
        rulesHtml +
        (block.chartLabel
          ? '<div class="rules-title"><h2>' + block.chartLabel + "</h2>" +
            (block.chartMeta ? "<span>" + block.chartMeta + "</span>" : "") + "</div>"
          : "") +
        (block.table && block.chart
          ? '<div class="fulfill-split"><table class="detail-table fulfill-meta"><thead><tr>' +
            block.table.headers.map((head) => "<th>" + head + "</th>").join("") +
            "</tr></thead><tbody>" +
            block.table.rows
              .map(
                (row) =>
                  "<tr><td>" +
                  row[0] +
                  '</td><td class="num">' +
                  Number(row[1]).toLocaleString("en-US") +
                  "</td></tr>"
              )
              .join("") +
            '</tbody></table><div class="fulfill-chart"><div class="chart" id="chart-' +
            index +
            '"></div></div></div>'
          : block.chart
            ? block.chart.scrollable
              ? '<div class="chart-scroll"><div class="chart" id="chart-' + index + '"></div></div>'
              : '<div class="chart" id="chart-' + index + '"></div>'
            : "") +
        (block.rows || []).map((row) =>
          '<div class="rank"><span>' + row.name + "</span><span>" + row.count + '</span><span><i style="width:' +
          Math.max(0, Math.min(100, row.rate)) + "%;background:" + row.color + '"></i></span><b>' + pct(row.rate) + "</b></div>"
        ).join("") +
        "</section>";
    }).join("") || '<section class="panel"><p class="note">' + (spec.empty || "暂无数据") + "</p></section>";
    document.getElementById("app").innerHTML =
      '<section class="panel"><div class="topbar"><span>' + spec.title + '</span>' +
      '<div class="center"><span class="status">正常</span><span class="value">' + spec.kpi + "</span></div>" +
      '<span class="meta">' + (spec.meta || "") + "</span></div>" + head + "</section>" + body;
    if (!window.echarts) return;
    blocks(spec).forEach((block, index) => {
      if (!block.chart) return;
      const el = document.getElementById("chart-" + index);
      const ch = block.chart;
      const n = ch.categories?.length || 0;
      if (ch.scrollable && ch.horizontal && n) {
        const visible = ch.visibleRows || 11;
        const rh = ch.rowHeight || 32;
        const wrap = el.parentElement;
        if (wrap) wrap.style.maxHeight = visible * rh + 28 + "px";
        el.style.height = n * rh + 24 + "px";
      } else if (ch.rowHeight && n) {
        el.style.height = Math.max(280, n * ch.rowHeight + 40) + "px";
      } else if (ch.legendScroll && (ch.series?.length || 0) > 8) {
        el.style.height = "360px";
      }
      echarts.init(el).setOption(chartOption(ch));
    });
  }

  window.Board = { mount, chartOption };
})();
