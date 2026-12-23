/**
 * mrp_pr_release_rate 数据集 grain 行 → BoardAssembler.buildPr（计算已在 SQL）
 */
(function (global) {
  function parseAttrs(raw) {
    if (raw == null) return {};
    if (typeof raw === "object") return raw;
    if (typeof raw === "string" && raw.trim()) {
      try {
        return JSON.parse(raw);
      } catch (_e) {
        return {};
      }
    }
    return {};
  }

  function mapGrainRow(r) {
    const metricRaw = r.metric_num;
    const metricNum =
      metricRaw == null || metricRaw === "" ? null : Number(metricRaw);
    return {
      grain: String(r.grain || "").trim(),
      series_key: String(r.series_key || "").trim(),
      bucket_key: String(r.bucket_key || "").trim(),
      sort_no: Number(r.sort_no) || 0,
      metric_num: metricNum != null && Number.isFinite(metricNum) ? metricNum : null,
      metric_num2: Number(r.metric_num2) || 0,
      metric_text:
        r.metric_text != null && String(r.metric_text) !== ""
          ? String(r.metric_text)
          : null,
      attrs: parseAttrs(r.attrs)
    };
  }

  function mapGrainRows(rawRows) {
    return (rawRows || []).map(mapGrainRow).filter((row) => row.grain);
  }

  function mergeGrainRows() {
  const parts = Array.prototype.slice.call(arguments);
  return mapGrainRows(parts.flat());
  }

  global.PrReleaseAdapter = {
    mapGrainRows,
    mergeGrainRows,
    /** @deprecated SQL 已输出 grain，请用 mergeGrainRows */
    toGrainRows: mergeGrainRows
  };
})(typeof window !== "undefined" ? window : globalThis);