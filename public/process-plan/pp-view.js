(function (global) {
  function parseAttrs(raw) {
    if (raw == null || raw === "") return {};
    if (typeof raw === "object") return raw;
    try { return JSON.parse(raw); } catch { return {}; }
  }
  function norm(rows) {
    return (rows || []).map((r) => ({ ...r, attrs: parseAttrs(r.attrs) }));
  }
  function of(rows, grain, series) {
    return norm(rows).filter((r) => r.grain === grain && (series == null || r.series_key === series))
      .sort((a, b) => (a.sort_no || 0) - (b.sort_no || 0));
  }
  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  function int(v) {
    return num(v).toLocaleString("en-US");
  }
  function pct(v) {
    return num(v).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 2 }) + "%";
  }
  function kpiHtml(items) {
    return '<div class="kpis">' + items.map((it) =>
      '<div class="kpi"><div class="name">' + it.name + '</div><div class="num ' + (it.color || "c-blue") + '">' +
      it.value + '</div>' + (it.sub ? '<div class="sub">' + it.sub + "</div>" : "") + "</div>"
    ).join("") + "</div>";
  }
  function base(extra) {
    return Object.assign({
      backgroundColor: "transparent",
      tooltip: { trigger: "axis" },
      grid: { left: 12, right: 16, top: 36, bottom: 8, containLabel: true },
      textStyle: { fontFamily: "Microsoft YaHei" }
    }, extra);
  }
  function donutOption(slices) {
    return {
      tooltip: { trigger: "item", formatter: "{b}: {c}%" },
      series: [{
        type: "pie",
        radius: ["58%", "78%"],
        label: { formatter: "{b}\n{c}%", fontSize: 11 },
        data: slices.map((s) => ({ name: s.name, value: num(s.value) }))
      }]
    };
  }
  function heatColor(v) {
    if (v == null || v === "") return "#f3f4f6";
    const n = num(v);
    if (n >= 90) return "#d9f2d0";
    if (n >= 85) return "#fde7b0";
    return "#f8c9c4";
  }
  function dayKey(day) {
    const parts = String(day).split("-").map(Number);
    const month = parts[0];
    const date = parts[1];
    return (month < 6 ? month + 12 : month) * 100 + date;
  }
  function heatCell(cell) {
    if (!cell || !cell.orders) return '<td style="background:#f3f4f6"></td>';
    const rate = cell.kits / cell.orders * 100;
    const shown = (Math.round(rate * 10) / 10).toFixed(1);
    return '<td style="background:' + heatColor(rate) + '"><div class="heat-pct">' + shown + "%" +
      '</div><div class="heat-frac">' + cell.kits + "/" + cell.orders + "</div></td>";
  }
  function heatTable(list, opt) {
    const rowTitle = (opt && opt.rowTitle) || "名称";
    const days = [];
    const map = new Map();
    list.forEach((r) => {
      const day = (r.attrs && r.attrs.day) || "";
      const name = r.metric_text || "";
      if (day && !days.includes(day)) days.push(day);
      if (!map.has(name)) map.set(name, {});
      const orders = r.attrs && r.attrs.orders != null ? num(r.attrs.orders) : num(r.metric_num2);
      const kits = r.attrs && r.attrs.kits != null ? num(r.attrs.kits) : 0;
      map.get(name)[day] = orders > 0 ? { orders, kits } : null;
    });
    days.sort((a, b) => dayKey(a) - dayKey(b));
    const head = '<tr><th class="left">' + esc(rowTitle) + '</th><th>合计</th>' + days.map((d) => "<th>" + esc(d) + "</th>").join("") + "</tr>";
    const body = [...map.entries()].map(([name, cells]) => {
      let kits = 0;
      let orders = 0;
      days.forEach((d) => {
        const cell = cells[d];
        if (!cell) return;
        kits += cell.kits;
        orders += cell.orders;
      });
      return "<tr><td class=\"left\">" + esc(name) + "</td>" + heatCell(orders ? { orders, kits } : null) +
        days.map((d) => heatCell(cells[d])).join("") + "</tr>";
    }).join("");
    return '<div class="scroll"><table class="data heat"><thead>' + head + "</thead><tbody>" + body + "</tbody></table></div>";
  }
  function dataTable(columns, records) {
    const head = "<tr>" + columns.map((c) => '<th data-key="' + esc(c.key) + '" class="' + (c.left ? "left" : "") + '">' + c.title + "</th>").join("") + "</tr>";
    const body = records.map((row) => "<tr>" + columns.map((c) => {
      const v = row[c.key];
      return '<td class="' + (c.left ? "left" : "") + '">' + (v == null ? "" : v) + "</td>";
    }).join("") + "</tr>").join("");
    return '<div class="scroll"><table class="data"><thead>' + head + "</thead><tbody>" + body + "</tbody></table></div>";
  }
  function esc(value) {
    return String(value ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  }
  function uniq(rows, pick) {
    const set = [];
    norm(rows).forEach((row) => {
      const value = pick(row);
      if (value != null && value !== "" && !set.includes(value)) set.push(value);
    });
    return set;
  }
  function dateBar() {
    const q = new URLSearchParams(location.search);
    const start = q.get("start_date") || "2026-11-01";
    const end = q.get("end_date") || "2027-02-06";
    return '<div class="filters dates">' +
      '<label>开始日期：<input id="start_date" type="date" value="' + esc(start) + '" /></label>' +
      '<label>结束日期：<input id="end_date" type="date" value="' + esc(end) + '" /></label>' +
      "</div>";
  }
  function selectBar(specs) {
    return '<div class="filters">' + specs.map((spec) =>
      '<label>' + esc(spec.label) + '：<select id="' + esc(spec.id) + '" class="sel"><option value="">全部</option>' +
      (spec.values || []).map((value) => '<option value="' + esc(value) + '">' + esc(value) + "</option>").join("") +
      "</select></label>"
    ).join("") +
      '<span class="query-actions"><button type="button" class="btn" id="q-search">查询</button>' +
      '<button type="button" class="btn ghost" id="q-reset">重置</button></span></div>';
  }
  function readSelects(ids) {
    const body = {
      start_date: document.getElementById("start_date").value,
      end_date: document.getElementById("end_date").value
    };
    ids.forEach((id) => {
      const value = document.getElementById(id)?.value || "";
      if (value) body[id] = value;
    });
    return body;
  }
  function resetSelects(ids) {
    document.getElementById("start_date").value = "2026-11-01";
    document.getElementById("end_date").value = "2027-02-06";
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
  }
  let seenLoad = false;
  function settleLoading() {
    const root = document.documentElement;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      seenLoad = true;
      root.classList.remove("is-loading", "is-refresh");
      root.classList.add("is-ready");
    }));
  }
  async function load(key, extra) {
    const root = document.documentElement;
    root.classList.add(seenLoad ? "is-refresh" : "is-loading");
    try {
      const id = PpDataConfig.datasets[key];
      return await QueryApi.runDataset(id, extra || {
        start_date: document.getElementById("start_date")?.value || "2026-11-01",
        end_date: document.getElementById("end_date")?.value || "2027-02-06"
      });
    } finally {
      settleLoading();
    }
  }
  document.documentElement.classList.add("is-loading");
  function pagerBar(total, page, pages, size) {
    return '<div class="pager"><span>共 ' + total + ' 条</span>' +
      '<button type="button" class="btn ghost pg-prev">上一页</button>' +
      '<span>' + page + " / " + pages + "</span>" +
      '<button type="button" class="btn ghost pg-next">下一页</button>' +
      '<label><select class="pg-size sel"><option value="50"' + (size === 50 ? " selected" : "") + '>50条/页</option>' +
      '<option value="100"' + (size === 100 ? " selected" : "") + '>100条/页</option>' +
      '<option value="200"' + (size === 200 ? " selected" : "") + '>200条/页</option></select></label></div>';
  }
  function mountPager(el, records, renderSlice) {
    let page = 1;
    let size = 50;
    function draw() {
      const pages = Math.max(1, Math.ceil(records.length / size) || 1);
      if (page > pages) page = 1;
      const slice = records.slice((page - 1) * size, page * size);
      el.innerHTML = renderSlice(slice) + pagerBar(records.length, page, pages, size);
      el.querySelector(".pg-prev").onclick = () => { if (page > 1) { page -= 1; draw(); } };
      el.querySelector(".pg-next").onclick = () => { if (page < pages) { page += 1; draw(); } };
      el.querySelector(".pg-size").onchange = (event) => { size = Number(event.target.value); page = 1; draw(); };
    }
    draw();
  }
  function chart(id) {
    const el = document.getElementById(id);
    if (!el || typeof echarts === "undefined") return null;
    return echarts.getInstanceByDom(el) || echarts.init(el);
  }
  global.PpView = {
    norm, of, num, int, pct, kpiHtml, base, donutOption, heatTable, dataTable, load, chart,
    esc, uniq, dateBar, selectBar, readSelects, resetSelects, mountPager
  };
})(typeof window !== "undefined" ? window : globalThis);
