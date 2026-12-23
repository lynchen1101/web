(function (global) {
  function parseAttrs(r) {
    const raw = r.attrs;
    if (raw == null || raw === "") return {};
    if (typeof raw === "object") return raw;
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }

  function norm(rows) {
    return (rows || []).map((r) => ({ ...r, attrs: parseAttrs(r) }));
  }

  function byGrain(rows) {
    const m = {};
    rows.forEach((r) => {
      const g = r.grain;
      if (!m[g]) m[g] = [];
      m[g].push(r);
    });
    return m;
  }

  function sorted(list) {
    return list.slice().sort((a, b) => (a.sort_no || 0) - (b.sort_no || 0));
  }

  function fmtInt(n) {
    return Number(n).toLocaleString("en-US");
  }

  function fmtPctNum(n, digits) {
    if (n == null || Number.isNaN(n)) return "—";
    return Number(n).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }) + "%";
  }

  function mean(nums) {
    const v = nums.filter((x) => x != null && !Number.isNaN(Number(x))).map(Number);
    if (!v.length) return null;
    return v.reduce((a, b) => a + b, 0) / v.length;
  }

  function weightedPct(rows, rateKey, weightKey) {
    let wSum = 0;
    let s = 0;
    rows.forEach((r) => {
      const w = Number(r[weightKey]);
      const rate = Number(r[rateKey]);
      if (!w || Number.isNaN(rate)) return;
      s += rate * w;
      wSum += w;
    });
    if (!wSum) return mean(rows.map((r) => Number(r[rateKey])));
    return s / wSum;
  }

  function chartBounds(data, floor, ceilPad) {
    const v = data.map(Number).filter((x) => !Number.isNaN(x));
    if (!v.length) return { min: floor ?? 0, max: 100 };
    let min = Math.min(...v);
    let max = Math.max(...v);
    const pad = ceilPad ?? 8;
    min = Math.max(floor ?? 0, Math.floor(min - pad));
    max = Math.ceil(max + pad);
    return { min, max };
  }

  function fulfillColor(rate) {
    return rate >= 70 ? "#e6c14a" : rate >= 30 ? "#e07a3d" : "#d64545";
  }

  function formatAxisLabel(raw) {
    const day = (raw || "").slice(0, 10);
    const time = raw.length >= 16 ? raw.slice(11, 16) : "";
    const monthDay = day.length >= 10 ? `${day.slice(5, 7)}-${day.slice(8, 10)}` : raw;
    if (time && time !== "00:00") return `${monthDay} ${time}`;
    return monthDay;
  }

  function lineModes(rows) {
    return [...new Set(norm(rows).filter((r) => r.grain === "line_point").map((r) => r.series_key))];
  }

  const rulesPr = [
    "期次释放率 = 该期次「不调整释放 PR 条数」÷ 该期次「建议 PR 总条数」",
    "区间总释放率 = Σ「不调整释放 PR 条数」÷ Σ「建议 PR 总条数」",
    "统计范围：所选日期区间内全球计划期次，可按组织筛选",
    "计划员为空保留并归入「未指定计划员」"
  ];

  function releaseRateAxisMax(values) {
    const nums = (values || []).map((x) => Number(x)).filter((x) => Number.isFinite(x));
    if (!nums.length) return undefined;
    const peak = Math.max(...nums);
    if (peak <= 0) return undefined;
    return Math.round(peak * 1.08 * 100) / 100;
  }

  function buildPr(rows) {
    const g = byGrain(norm(rows));
    const line = sorted(g.line_point || []);
    const weeks = line.map((r) => r.bucket_key);
    const trend = line.map((r) => Number(r.metric_num));
    const barRows = sorted(g.bar_h_point || []).sort(
      (a, b) => Number(b.metric_num) - Number(a.metric_num)
    );
    const barCount = barRows.length;
    const seriesNames = barRows.map((r) => r.series_key);
    [...new Set((g.multi_point || []).map((r) => r.series_key))].forEach((name) => {
      if (!seriesNames.includes(name)) seriesNames.push(name);
    });
    const kpiVal = weightedPct(line, "metric_num", "metric_num2");
    const prTotal = line.reduce((s, r) => s + (Number(r.metric_num2) || 0), 0);
    const multi = g.multi_point || [];
    const periodTrendMax = releaseRateAxisMax(trend);
    const plannerTrendMax = releaseRateAxisMax(multi.map((r) => Number(r.metric_num)));
    return {
      title: "PR直接释放率",
      kpi: fmtPctNum(kpiVal, 1),
      meta: weeks.length + "个期次 · " + fmtInt(prTotal) + "条建议 PR",
      topLabel: "TOP3 计划员 · 区间",
      topStack: true,
      tops: sorted(g.top || []).map((r) => ({ name: r.series_key, value: r.metric_num })),
      charts: [
        {
          sub: "上：按期次趋势；中：按计划员释放率从高到低；下：各计划员释放率趋势",
          rules: rulesPr,
          chartLabel: "BY计划期次",
          chart: { name: "直接释放率", categories: weeks, data: trend, min: 0, max: periodTrendMax }
        },
        {
          title: "BY计划员 · 释放率从高到低",
          tools: '<span class="chart-meta">' + barCount + "位（释放率降序，可滚动）</span>",
          chart: {
            type: "bar",
            horizontal: true,
            name: "释放率",
            categories: barRows.map((r) => r.series_key),
            data: barRows.map((r) => Number(r.metric_num)),
            min: 0,
            max: 100,
            scrollable: true,
            visibleRows: 11,
            rowHeight: 32
          }
        },
        {
          title: "BY计划员 · 释放率趋势",
          tools:
            '<span class="chart-meta">' + seriesNames.length + "位计划员（全部趋势）</span>",
          chart: {
            categories: weeks,
            min: 0,
            max: plannerTrendMax,
            legendScroll: true,
            series: seriesNames.map((name) => ({
              name,
              data: sorted((g.multi_point || []).filter((r) => r.series_key === name)).map((r) =>
                Number(r.metric_num)
              )
            }))
          }
        }
      ]
    };
  }

  const FC_BLOCK = {
    LV2: { title: "LV2·按计划员", sub: "42位计划员（释放率升序）", totalMat: 16582, directLast: 8734 },
    LV3: { title: "LV3·组织品类", sub: "18个组织品类（释放率升序）", totalMat: 11978, directLast: 5892 }
  };

  function forecastViewsFromRows(rows) {
    const list = norm(rows);
    const views = {};
    lineModes(rows).forEach((mode) => {
      const line = sorted(list.filter((r) => r.grain === "line_point" && r.series_key === mode));
      const bar = sorted(list.filter((r) => r.grain === "bar_h_point" && r.series_key === mode));
      const cfg = FC_BLOCK[mode] || { title: mode, sub: "", totalMat: 0, directLast: 0 };
      const last = line[line.length - 1];
      const lastWeek = last?.bucket_key || "W-20261123";
      const lastRate = Number(last?.metric_num);
      const total = Number(last?.metric_num2) || cfg.totalMat;
      const direct = Number.isFinite(lastRate) ? Math.round((total * lastRate) / 100) : cfg.directLast;
      views[mode] = {
        kpi: fmtPctNum(mean(line.map((r) => Number(r.metric_num))), 2),
        meta: lastWeek + " · " + fmtInt(direct) + " / " + fmtInt(total) + "个料号直接释放",
        rulesMeta: line.length + "个期次",
        lv1: line.map((r) => Number(r.metric_num)),
        blockTitle: cfg.title,
        blockSub: cfg.sub,
        bar: { categories: bar.map((r) => r.bucket_key), data: bar.map((r) => Number(r.metric_num)) },
        defaultPeriod: lastWeek
      };
    });
    return views;
  }

  function buildForecast(rows) {
    const views = forecastViewsFromRows(rows);
    const mode = "LV2";
    const v = views[mode] || views.LV2 || Object.values(views)[0];
    const weeks = sorted(norm(rows).filter((r) => r.grain === "line_point" && r.series_key === mode)).map((r) => r.bucket_key);
    if (!v) return { title: "物料预测直接释放率", kpi: "—", meta: "", charts: [] };
    return {
      title: "物料预测直接释放率",
      kpi: v.kpi,
      meta: v.meta,
      charts: [
        {
          title: "物料预测直接释放率",
          tools:
            '<div class="modes" id="view-switch">' +
            '<button type="button" class="on" data-mode="LV2">LV2 计划员</button>' +
            '<button type="button" data-mode="LV3">LV3 组织品类</button>' +
            '<select id="period" aria-label="期次">' +
            weeks.map((w) => '<option value="' + w + '"' + (w === v.defaultPeriod ? " selected" : "") + ">" + w + "</option>").join("") +
            "</select></div>",
          sub: "料号级：所有月份组织数量 = 调整后数量 → 直接释放",
          subLine: true,
          rulesTitle: "LV1·各期次直接释放率",
          rulesLabel: "LV1计算口径",
          rulesMeta: v.rulesMeta,
          rules: [
            "是否直接释放（料号）：该料号在该期次下所有月份/分桶的「组织数量 = 调整后数量」均成立 → 是，任一不成立 → 否",
            "料号总数 = 该期次全量料号数；直接释放料号数 = 是否直接释放为「是」的料号数",
            "料号级直接释放率 = 直接释放料号数 ÷ 料号总数",
            "示例：W-20261116 直接释放料号 16,364 / 料号总数 16,571 = 98.75%"
          ],
          chart: { categories: weeks, data: v.lv1, min: 0, max: 100 }
        },
        {
          title: v.blockTitle,
          sub: v.blockSub,
          chart: {
            type: "bar",
            horizontal: true,
            name: "直接释放率",
            categories: v.bar.categories,
            data: v.bar.data,
            min: 0,
            max: 100
          }
        }
      ],
      _forecastViews: views
    };
  }

  const CALL_META_PREFIX = { "DUN-WEEK": "DUN-WEEK · W-20261130 · ", "DUN-DAY": "DUN-DAY · W-20261130 · " };
  const CALL_TOTAL = { "DUN-WEEK": 8001, "DUN-DAY": 4991 };

  function callSetsFromRows(rows) {
    const list = norm(rows);
    const sets = {};
    lineModes(rows).forEach((mode) => {
      const pts = sorted(list.filter((r) => r.grain === "line_point" && r.series_key === mode));
      const data = pts.map((r) => Number(r.metric_num));
      const bounds = chartBounds(data, 0, 5);
      const last = pts[pts.length - 1];
      const total = Number(last?.metric_num2) || CALL_TOTAL[mode] || 1;
      const rate = Number(last?.metric_num);
      const direct = Number.isFinite(rate) ? Math.round((total * rate) / 100) : 0;
      sets[mode] = {
        kpi: fmtPctNum(mean(data), 2),
        meta: (CALL_META_PREFIX[mode] || "") + fmtInt(direct) + " / " + fmtInt(total) + "个料号直接释放",
        categories: pts.map((r) => r.bucket_key),
        data,
        min: bounds.min,
        max: bounds.max
      };
    });
    return sets;
  }

  function buildCall(rows) {
    const sets = callSetsFromRows(rows);
    const row = sets["DUN-WEEK"] || Object.values(sets)[0];
    return {
      title: "叫料计划直接释放率",
      kpi: row.kpi,
      meta: row.meta,
      charts: [
        {
          title: "叫料计划直接释放率",
          tools:
            '<div class="modes">' +
            '<button type="button" class="on" data-mode="DUN-WEEK">DUN-WEEK</button>' +
            '<button type="button" data-mode="DUN-DAY">DUN-DAY</button>' +
            "<span>5个叫料期次</span>" +
            '<select aria-label="叫料期次"><option>W-20261130</option></select>' +
            "</div>",
          rules: [
            "模式：DUN-WEEK 与 DUN-DAY 分别统计，切换后按各自叫料期次计算，规则完全一致",
            "直接释放：料号在该叫料期次下所有分桶「原始需求量 = 调整后需求量」→ 是，任一不等 → 否",
            "料号总数 = 该期次全量料号数；直接释放料号数 = 是否直接释放为「是」的料号数",
            "料号级直接释放率 = 直接释放料号数 ÷ 料号总数",
            "剔除范围：叫料期次属于 2026 年 10 月的期次不纳入统计",
            "数据源：叫料计划调整明细表（sourceCode = 当前模式）"
          ],
          chart: Object.assign({ color: "#3dd68c" }, row)
        }
      ],
      _callSets: sets
    };
  }

  function buildWave(rows) {
    const g = byGrain(norm(rows));
    const line = sorted(g.line_point || []);
    const weeks = line.map((r) => r.bucket_key);
    const lv1 = line.map((r) => Number(r.metric_num));
    const seriesNames = [...new Set((g.multi_point || []).map((r) => r.series_key))];
    const kpiVal = mean(lv1);
    return {
      title: "物料计划波动率",
      kpi: fmtPctNum(kpiVal, 2),
      meta: "W-20261116 - 2026-11-16 · 整体趋势",
      charts: [
        {
          title: "物料计划波动率",
          sub: "按业务大类·合伙人大组·业务分组逐层展示；单料号波动同波动率1规则",
          rulesTitle: "LV1·BY计划期次波动率",
          rulesMeta: weeks.length + "个期次 · 整体趋势",
          rulesLabel: "LV1取值口径与剔除规则",
          rules: [
            "本期总量 = Σ RECEIVE[窗口起始日, 期次起始日] + Σ MRP_ADJ[期次起始日, 窗口结束日]",
            "上期总量 = 同一固定窗口内上一期次的本期总量（不得为月比较）",
            "单颗料号波动率 = |本期总量 - 上期总量| ÷ 上期总量（上期 ≤ 0 不计算）",
            "剔除规则 1：本期预测总量 < 500 pcs 或上期预测总量 < 500 pcs 的料号不纳入计算",
            "剔除规则 2：料号不以 YC 开头，且计划员编码含 YC 的料号不纳入计算",
            "剔除规则 3：料号以 MC 开头，且业务大类为委外，且计划员为空的料号不纳入计算",
            "汇总：LV3 业务分层 → 单料号波动率算术平均；LV2/LV1 逐层取下层平均",
            "固定窗口：10月 2026-09-28–2026-10-26；11月 2026-11-02–2026-11-23；12月 2026-11-30–2026-12-28",
            "数据源：themetis_data.mrp_business_kpi_wave_rate"
          ],
          chart: { categories: weeks, data: lv1, min: 0, max: 100 }
        },
        {
          title: "LV2 · BY业务大类波动率趋势",
          sub: "3个业务大类 · " + weeks.length + "个期次",
          chart: {
            categories: weeks,
            min: 0,
            max: 100,
            series: seriesNames.map((name) => ({
              name,
              data: sorted((g.multi_point || []).filter((r) => r.series_key === name)).map((r) => Number(r.metric_num))
            }))
          }
        }
      ]
    };
  }

  function buildFulfill(rows) {
    const g = byGrain(norm(rows));
    const tableRows = sorted(g.table_row || []).map((r) => {
      const rate = Number(r.metric_num);
      return {
        name: r.series_key,
        count: Number(r.metric_num2),
        rate,
        color: fulfillColor(rate)
      };
    });
    const kpiVal = mean(tableRows.map((r) => r.rate));
    const partTotal = tableRows.reduce((s, r) => s + r.count, 0);
    return {
      title: "物料需求满足率",
      kpi: fmtPctNum(kpiVal, 2),
      meta: "2026-10 · " + fmtInt(partTotal) + "颗料号（分母≥5,000）· 中位数 100.00%",
      charts: [
        {
          title: "物料需求满足率",
          sub: "分子=末期次RECEIVE； 分母 = 前期次本期预测总量；L3/整体取各料号满足率算术平均；",
          rulesLine: true,
          rulesLabel: "计算口径",
          rules: [
            "分子 = 该月固定窗口最后一期次的 RECEIVE 合计",
            "分母 = 该月固定窗口第一期次的本期预测总量",
            "本期预测总量 = Σ RECEIVE[窗口起始日, 期次起始日) + Σ MRP_ADJ[期次起始日, 窗口结束日]",
            "满足率 = min(分子 ÷ 分母, 100%)；L3/整体取各料号满足率的算术平均",
            "固定窗口：10月 2026-09-28–2026-10-26；11月 2026-11-02–2026-11-23；12月 2026-11-30–2026-12-28。分母 < 5,000 的料号不纳入计算"
          ],
          chartLabel: "LV2 · 各 L3 品类满足率",
          chartMeta: tableRows.length + " 个 L3 品类 · 固定前 4 类 + 其余升序",
          table: { headers: ["L3品类", "料号数"], rows: tableRows.map((row) => [row.name, row.count]) },
          chart: {
            type: "bar",
            horizontal: true,
            rowHeight: 36,
            hideCategoryAxis: true,
            categories: tableRows.map((row) => row.name),
            data: tableRows.map((row) => ({ value: row.rate, count: row.count, itemStyle: { color: row.color } })),
            min: 0,
            max: 100
          }
        }
      ]
    };
  }

  function buildCommit(rows) {
    const g = byGrain(norm(rows));
    const bars = sorted(g.bar_point || []);
    const vals = bars.map((r) => Number(r.metric_num));
    const nonzero = vals.filter((v) => v > 0);
    const kpiVal = nonzero.length ? nonzero.reduce((a, b) => a + b, 0) / nonzero.length : null;
    const chartMax = Math.max(4000, Math.ceil(Math.max(...vals, 0) * 1.05));
    return {
      title: "物料承诺达成率",
      kpi: kpiVal != null ? Number(kpiVal).toFixed(2) + "%" : "—",
      meta: nonzero.length + "个周桶可计算",
      topLabel: "TOP物料",
      topDash: true,
      tops: sorted(g.top || []).map((r) => ({ name: r.series_key, value: Number(r.metric_num) })),
      chartTitle: "物料承诺达成率",
      sub: "实际到料 ÷ MIN(供应商承诺, 叫料计划)，按周桶",
      chart: {
        type: "bar",
        color: "#3dd68c",
        categories: bars.map((r) => r.bucket_key),
        data: vals,
        min: 0,
        max: chartMax
      }
    };
  }

  function buildUrgentPayload(rows) {
    const g = byGrain(norm(rows));
    const specs = sorted(g.month_stat || []).map((r) => ({
      name: r.bucket_key,
      count: Number(r.metric_num),
      planners: Number(r.metric_num2)
    }));
    const detail = sorted(g.table_row || []).map((r) => ({
      month: r.bucket_key,
      name: r.metric_text,
      count: Number(r.metric_num)
    }));
    const last = specs[specs.length - 1];
    const chartMax = Math.max(8000, Math.ceil(Math.max(...specs.map((s) => s.count), 0) * 1.05));
    return {
      kpi: last ? String(last.count) : "—",
      meta: last ? last.name + " · " + last.planners + "位计划员" : "",
      chartMax,
      specs,
      detail
    };
  }

  function buildMrpAccuracyView(rows, figureCode) {
    const list = norm(rows);
    const top = sorted(list.filter((r) => r.grain === "top" && r.series_key === figureCode)).map((r) => ({
      name: r.bucket_key,
      value: Number(r.metric_num)
    }));
    const trendPts = sorted(list.filter((r) => r.grain === "line_point" && r.series_key === figureCode));
    const lv2Pts = sorted(list.filter((r) => r.grain === "bar_h_point" && r.series_key === figureCode));
    let planSum = 0;
    let actualSum = 0;
    trendPts.forEach((r) => {
      const plan = Number(r.metric_num2);
      const rate = Number(r.metric_num);
      if (!plan || Number.isNaN(rate)) return;
      planSum += plan;
      actualSum += (plan * rate) / 100;
    });
    const kpiVal = planSum ? (actualSum / planSum) * 100 : mean(trendPts.map((r) => Number(r.metric_num)));
    const trendMax = trendPts.reduce((m, r) => Math.max(m, Number(r.metric_num) || 0), 0);
    return {
      kpi: kpiVal,
      top,
      trend: {
        categories: trendPts.map((r) => formatAxisLabel(r.bucket_key || r.metric_text || "")),
        series: [{ name: "准确率", data: trendPts.map((r) => Number(r.metric_num)), color: "#4da3ff" }],
        min: 0,
        max: trendMax > 0 && trendMax <= 200 ? 200 : undefined,
        labelRotate: trendPts.length > 12 ? -45 : 0,
        dataZoom: trendPts.length > 16
      },
      lv2: {
        categories: lv2Pts.map((r) => r.bucket_key),
        series: [{ name: "准确率", data: lv2Pts.map((r) => Number(r.metric_num)), color: "#f0a030" }]
      },
      dimensionPointCount: trendPts.length,
      lv2Total: lv2Pts.length
    };
  }

  function mrpAccuracyOrgCodes(rows) {
    return sorted(norm(rows).filter((r) => r.grain === "org_code")).map((r) => r.bucket_key);
  }

  function mrpAccuracyDateBounds(rows, figureCode) {
    let start = "";
    let end = "";
    norm(rows)
      .filter((r) => r.grain === "line_point" && r.series_key === figureCode)
      .forEach((r) => {
        const day = (r.bucket_key || "").slice(0, 10);
        if (!day) return;
        if (!start || day < start) start = day;
        if (!end || day > end) end = day;
      });
    return { start, end };
  }

  global.BoardAssembler = {
    norm,
    buildPr,
    buildForecast,
    forecastViewsFromRows,
    buildCall,
    callSetsFromRows,
    buildWave,
    buildFulfill,
    buildCommit,
    buildUrgentPayload,
    buildMrpAccuracyView,
    mrpAccuracyOrgCodes,
    mrpAccuracyDateBounds,
    formatAxisLabel
  };
})(typeof window !== "undefined" ? window : globalThis);