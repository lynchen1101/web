/**
 * PR 释放率默认查询区间：当前月向前 2 个月首周周一 ～ 本周周一（本地历）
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

  function defaultRange(refDate) {
    const now = refDate ? new Date(refDate) : new Date();
    const twoMonthsBackFirst = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    return {
      start_date: toYmd(mondayOfWeekContaining(twoMonthsBackFirst)),
      end_date: toYmd(mondayOfWeekContaining(now))
    };
  }

  global.MpoPrDateDefaults = { defaultRange, mondayOfWeekContaining, toYmd };
})(typeof window !== "undefined" ? window : globalThis);