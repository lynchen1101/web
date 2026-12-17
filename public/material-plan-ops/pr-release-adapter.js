/**
 * themetis_data.mrp_business_pr_release_rate → BoardAssembler.buildPr 所需的 grain 行
 */
(function (global) {
  const EXCLUDED_PLANNERS = new Set(
    [
      "zixiang.wu",
      "xingxing.huang",
      "xiaohua.ao",
      "tommy.long",
      "meixia.liu",
      "lily.xiong",
      "johnny.huang",
      "hunter.cheung",
      "hongyi.fang",
      "duke.chen"
    ].map((s) => s.toLowerCase())
  );

  function mapRow(r) {
    return {
      planningPeriodCode: String(r.planning_period_code || "").trim(),
      organizationCode: String(r.organization_code || "").trim(),
      plannerCode: String(r.planner_code || "").trim(),
      totalPrCnt: Number(r.total_pr_cnt) || 0,
      releasePrCnt: Number(r.release_pr_cnt) || 0
    };
  }

  function periodSortKey(code) {
    const m = String(code || "").match(/([0-9]{8})$/);
    return m ? m[1] : code;
  }

  function plannerLabel(code) {
    const c = String(code || "").trim();
    if (!c || c === "计划员为空") return "未指定计划员";
    return c;
  }

  function isExcluded(plannerCode) {
    const c = String(plannerCode || "").trim().toLowerCase();
    return c && EXCLUDED_PLANNERS.has(c);
  }

  function ratePct(release, total) {
    if (!total) return null;
    return Math.round((release / total) * 1000) / 10;
  }

  function filterRows(rows) {
    return (rows || []).map(mapRow).filter((r) => !isExcluded(r.plannerCode));
  }

  function toGrainRows(rawRows) {
    const rows = filterRows(rawRows);
    if (!rows.length) return [];

    const byPeriod = new Map();
    rows.forEach((r) => {
      const k = r.planningPeriodCode;
      const cur = byPeriod.get(k) || { release: 0, total: 0 };
      cur.release += r.releasePrCnt;
      cur.total += r.totalPrCnt;
      byPeriod.set(k, cur);
    });

    const periods = [...byPeriod.keys()].sort((a, b) => periodSortKey(a).localeCompare(periodSortKey(b)));
    const out = [];
    let sortNo = 0;

    periods.forEach((period, i) => {
      const agg = byPeriod.get(period);
      const pct = ratePct(agg.release, agg.total);
      if (pct == null) return;
      out.push({
        grain: "line_point",
        series_key: "direct",
        bucket_key: period,
        sort_no: i,
        metric_num: pct,
        metric_num2: agg.total,
        metric_text: null,
        attrs: { release_pr_cnt: agg.release, total_pr_cnt: agg.total }
      });
    });

    const byPlanner = new Map();
    rows.forEach((r) => {
      const name = plannerLabel(r.plannerCode);
      const cur = byPlanner.get(name) || { release: 0, total: 0 };
      cur.release += r.releasePrCnt;
      cur.total += r.totalPrCnt;
      byPlanner.set(name, cur);
    });

    const plannerRates = [...byPlanner.entries()]
      .map(([name, agg]) => ({
        name,
        pct: ratePct(agg.release, agg.total),
        release: agg.release,
        total: agg.total
      }))
      .filter((p) => p.pct != null)
      .sort((a, b) => b.pct - a.pct);

  var topInterval = plannerRates.filter(function (p) {
    return p.name !== "未指定计划员";
  }).slice(0, 3);

  topInterval.forEach(function (p, i) {
        out.push({
          grain: "top",
          series_key: p.name,
          bucket_key: "",
          sort_no: i,
          metric_num: p.pct,
          metric_num2: p.total,
          metric_text: null,
          attrs: {}
        });
      });

    plannerRates.forEach((p, i) => {
      out.push({
        grain: "bar_h_point",
        series_key: p.name,
        bucket_key: "",
        sort_no: i,
        metric_num: p.pct,
        metric_num2: p.total,
        metric_text: null,
        attrs: {}
      });
    });

    plannerRates.forEach((pl) => {
      periods.forEach((period, pi) => {
        const slice = rows.filter((r) => r.planningPeriodCode === period && plannerLabel(r.plannerCode) === pl.name);
        let release = 0;
        let total = 0;
        slice.forEach((r) => {
          release += r.releasePrCnt;
          total += r.totalPrCnt;
        });
        const pct = ratePct(release, total);
        if (pct == null) return;
        out.push({
          grain: "multi_point",
          series_key: pl.name,
          bucket_key: period,
          sort_no: pi,
          metric_num: pct,
          metric_num2: total,
          metric_text: null,
          attrs: {}
        });
      });
    });

    return out;
  }

  function organizationOptions(rawRows) {
    const set = new Set();
    (rawRows || []).forEach((r) => {
      const c = String(r.organization_code || "").trim();
      if (c) set.add(c);
    });
    return [...set].sort();
  }

  global.PrReleaseAdapter = {
    toGrainRows,
    organizationOptions,
    mapRow,
    EXCLUDED_PLANNERS
  };
})(typeof window !== "undefined" ? window : globalThis);