/**
 * 物料计划准确率：themetis_data.mrp_business_jit_ok_rate 行 → 看板视图。
 * 计划 source_code=MRP_PLAN；实际 source_code 与 figure_code 同名（DUN-DAY / DUN-TIME）。
 */
(function (global) {
  const FIGURE_DEFAULT = "DUN-DAY";
  const SOURCE_PLAN = "MRP_PLAN";
  /** TOP 固定顺序（不按准确率排序） */
  const FIXED_LV1 = ["结构件", "镜头模组", "PCB", "一级料（电脑）"];

  function qtyOf(row) {
    const value = Number(row.bucketQty);
    return Number.isFinite(value) ? value : 0;
  }

  function toDateKey(value) {
    return value ? String(value).slice(0, 10) : "";
  }

  function inDateRange(value, start, end) {
    const day = toDateKey(value);
    if (!day) return false;
    if (start && day < start) return false;
    if (end && day > end) return false;
    return true;
  }

  function accuracyRate(actual, plan) {
    if (!plan) return null;
    return Math.round((actual / plan) * 10000) / 100;
  }

  function scopedRows(rows, filters, figureCode) {
    return (rows || []).filter((row) => {
      if (row.figureCode !== figureCode) return false;
      if (filters.organizationCode && row.organizationCode !== filters.organizationCode) return false;
      return inDateRange(row.bucketFromDate, filters.startDate, filters.endDate);
    });
  }

  /**
   * 以 DUN-DAY 为例：计划 figure_code+source_code 均为维度码，实际 figure_code=维度码 且 source_code=维度码。
   * 计划行：figure_code=DUN-DAY 且 source_code=MRP_PLAN。
   */
  function splitQty(rows, figureCode) {
    let actual = 0;
    let plan = 0;
    rows.forEach((row) => {
      if (row.figureCode !== figureCode) return;
      if (row.sourceCode === SOURCE_PLAN) {
        plan += qtyOf(row);
      } else if (row.sourceCode === figureCode) {
        actual += qtyOf(row);
      }
    });
    return { actual, plan, rate: accuracyRate(actual, plan) };
  }

  function organizationOptions(rows) {
    const set = new Set();
    (rows || []).forEach((row) => {
      const code = row.organizationCode == null ? "" : String(row.organizationCode).trim();
      if (code) set.add(code);
    });
    return [...set].sort();
  }

  function uniquePeriodOptions(metaRows) {
    const byKey = new Map();
    (metaRows || []).forEach((r) => {
      const code = String(r.planning_period_code || "").trim();
      if (!code) return;
      const key = code.toLowerCase();
      const start = r.start_date || "";
      const end = r.end_date || "";
      const cur = byKey.get(key);
      if (!cur) {
        byKey.set(key, { code, start, end });
        return;
      }
      if (start && (!cur.start || start < cur.start)) cur.start = start;
      if (end && (!cur.end || end > cur.end)) cur.end = end;
      if (code > cur.code) cur.code = code;
    });
    return [...byKey.values()].sort((a, b) => b.code.localeCompare(a.code));
  }

  function groupRate(rows, figureCode, keyOf) {
    const grouped = new Map();
    rows.forEach((row) => {
      const key = keyOf(row);
      if (!key) return;
      const list = grouped.get(key) || [];
      list.push(row);
      grouped.set(key, list);
    });
    const result = [];
    grouped.forEach((list, name) => {
      const rate = splitQty(list, figureCode).rate;
      if (rate !== null) result.push({ name, rate });
    });
    return result;
  }

  function formatAxisLabel(raw) {
    const day = toDateKey(raw);
    const time = raw.length >= 16 ? raw.slice(11, 16) : "";
    const monthDay = day.length >= 10 ? day.slice(5, 7) + "-" + day.slice(8, 10) : raw;
    if (time && time !== "00:00") return monthDay + " " + time;
    return monthDay;
  }

  function buildDashboard(rows, filters) {
    const figure = filters.dimension || FIGURE_DEFAULT;
    const scoped = scopedRows(rows, filters, figure);
    const kpi = splitQty(scoped, figure).rate;
    const lv1Rate = new Map(
      groupRate(scoped, figure, (row) => row.materialCategoryLv1 || "").map((item) => [item.name, item.rate])
    );
    const top = FIXED_LV1.map((name) => ({ name, value: lv1Rate.get(name) ?? null }));

    const trendGroups = groupRate(scoped, figure, (row) => row.bucketFromDate || "").sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    const trendMax = trendGroups.reduce((max, item) => Math.max(max, item.rate), 0);

    const topNames = new Set(FIXED_LV1);
    const rest = groupRate(scoped, figure, (row) => row.materialCategoryLv2 || "")
      .filter((item) => !topNames.has(item.name))
      .sort((a, b) => a.rate - b.rate);
    const fixedLv2 = FIXED_LV1.map((name) => ({ name, rate: lv1Rate.get(name) ?? null }));
    const lv2All = [
      ...fixedLv2.filter((item) => item.rate !== null),
      ...rest
    ];
    const lv2Items = lv2All.slice(0, 20);

    return {
      kpi,
      top,
      trend: {
        categories: trendGroups.map((item) => formatAxisLabel(item.name)),
        series: [{ name: "准确率", data: trendGroups.map((item) => item.rate) }],
        min: 0,
        max: trendMax > 0 && trendMax <= 200 ? 200 : undefined,
        labelRotate: trendGroups.length > 12 ? -45 : 0,
        dataZoom: trendGroups.length > 16
      },
      lv2: {
        categories: lv2Items.map((item) => item.name),
        series: [{ name: "准确率", data: lv2Items.map((item) => item.rate) }]
      },
      dimensionPointCount: trendGroups.length,
      lv2Total: lv2All.length
    };
  }

  function mapApiRow(r) {
    return {
      planningPeriodCode: r.planning_period_code,
      organizationCode: r.organization_code,
      materialCategoryLv1: r.material_category_lv1,
      materialCategoryLv2: r.material_category_lv2,
      bucketFromDate: r.bucket_from_date,
      bucketQty: r.bucket_qty,
      figureCode: r.figure_code,
      sourceCode: r.source_code
    };
  }

  global.MrpAccuracyAdapter = {
    FIGURE_DEFAULT,
    FIGURE_WEEK: FIGURE_DEFAULT,
    SOURCE_PLAN,
    FIXED_LV1,
    buildDashboard,
    organizationOptions,
    uniquePeriodOptions,
    mapApiRow,
    toDateKey,
    splitQty
  };
})(typeof window !== "undefined" ? window : globalThis);
