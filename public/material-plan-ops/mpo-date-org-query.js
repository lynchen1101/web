/**
 * 物料计划看板页内查询条：开始/结束日期、组织、查询（各页独立挂载）
 */
(function (global) {
  function mount(options) {
    const root = document.getElementById(options.mountId || "board-query");
    if (!root) return;
    const urlQ =
      typeof location !== "undefined" ? new URLSearchParams(location.search) : new URLSearchParams();
    const p = global.QueryParams ? QueryParams.fromSearch() : { start_date: "2026-10-01", end_date: "2026-12-09", organization_code: "" };
    const dr = typeof options.defaultRange === "function" ? options.defaultRange() : null;
    const start_date = urlQ.has("start_date") ? p.start_date : dr?.start_date || p.start_date;
    const end_date = urlQ.has("end_date") ? p.end_date : dr?.end_date || p.end_date;
    const organization_code = p.organization_code || "";
    function dateFieldHtml(id, value) {
      return (
        '<span class="date-field">' +
        '<input id="' +
        id +
        '" type="date" value="' +
        (value || "") +
        '" />' +
        '<button type="button" class="date-picker-btn" data-date-input="' +
        id +
        '" aria-label="选择日期" title="选择日期"></button>' +
        "</span>"
      );
    }
    root.innerHTML =
      '<div class="filters">' +
      "<label>开始日期" +
      dateFieldHtml("f-start", start_date) +
      "</label>" +
      "<label>结束日期" +
      dateFieldHtml("f-end", end_date) +
      "</label>" +
      '<label>组织<select id="f-org" class="sel"><option value="">全部组织</option></select></label>' +
      '<button type="button" class="btn" id="f-search">查询</button>' +
      "</div>";
    const orgSel = root.querySelector("#f-org");
    if (options.orgChoices && orgSel) {
      options.orgChoices.forEach((code) => {
        const opt = document.createElement("option");
        opt.value = code;
        opt.textContent = code;
        if (organization_code === code) opt.selected = true;
        orgSel.appendChild(opt);
      });
    } else if (organization_code && orgSel) {
      const opt = document.createElement("option");
      opt.value = organization_code;
      opt.textContent = organization_code;
      opt.selected = true;
      orgSel.appendChild(opt);
    }
    root.querySelector("#f-search").addEventListener("click", () => {
      if (typeof options.onSearch === "function") options.onSearch();
    });
    root.querySelectorAll(".date-picker-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const input = document.getElementById(btn.getAttribute("data-date-input"));
        if (!input) return;
        if (typeof input.showPicker === "function") input.showPicker();
        else input.focus();
      });
    });
  }

  function read() {
    return {
      start_date: document.getElementById("f-start")?.value || QueryParams.DEFAULT_START,
      end_date: document.getElementById("f-end")?.value || QueryParams.DEFAULT_END,
      organization_code: document.getElementById("f-org")?.value || ""
    };
  }

  function toRunBody(extra) {
    const f = read();
    const body = { start_date: f.start_date, end_date: f.end_date, ...(extra || {}) };
    if (f.organization_code) body.organization_code = f.organization_code;
    return body;
  }

  global.MpoDateOrgQuery = { mount, read, toRunBody };
})(typeof window !== "undefined" ? window : globalThis);