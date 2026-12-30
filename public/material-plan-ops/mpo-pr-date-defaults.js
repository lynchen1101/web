/**
 * 默认查询区间：开始 = 当月向前 3 个月的 1 号；结束见 defaultRange / reportDefaultRange
 */
(function (global) {
  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function toYmd(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  /** 日期 d 所在周的周一（周一为一周起点） */
  function mondayOfWeekContaining(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const day = x.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    x.setDate(x.getDate() + diff);
    return x;
  }

  function defaultStartDate(refDate) {
    const now = refDate ? new Date(refDate) : new Date();
    return toYmd(new Date(now.getFullYear(), now.getMonth() - 3, 1));
  }

  function defaultRange(refDate) {
    const now = refDate ? new Date(refDate) : new Date();
    return {
      start_date: defaultStartDate(now),
      end_date: toYmd(mondayOfWeekContaining(now))
    };
  }

  function reportDefaultRange(refDate) {
    const now = refDate ? new Date(refDate) : new Date();
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { start_date: defaultStartDate(now), end_date: toYmd(monthEnd) };
  }

  global.MpoPrDateDefaults = {
    defaultRange,
    reportDefaultRange,
    defaultStartDate,
    mondayOfWeekContaining,
    toYmd
  };
})(typeof window !== "undefined" ? window : globalThis);