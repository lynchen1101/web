(function (global) {
  const materialBoard = typeof location !== "undefined" && /material-plan-ops/.test(location.pathname);
  let seenLoad = false;
  let ticket = 0;

  function ensureLoadStyle() {
    if (!materialBoard || document.getElementById("board-load-style")) return;
    const style = document.createElement("style");
    style.id = "board-load-style";
    style.textContent = [
      "html.is-loading #app:empty{min-height:360px;border-radius:8px;background:linear-gradient(100deg,#f3f6fa 30%,#e7edf6 50%,#f3f6fa 70%);background-size:220% 100%;animation:sheen 1.15s ease-in-out infinite}",
      "html.is-loading .panel,html.is-reveal .panel{position:relative;min-height:88px}",
      "html.is-loading .panel::after,html.is-reveal .panel::after{content:'';position:absolute;inset:0;z-index:2;border-radius:inherit;pointer-events:none;background:#ffffff}",
      "html.is-loading .panel::after{background:linear-gradient(100deg,#f3f6fa 30%,#e7edf6 50%,#f3f6fa 70%);background-size:220% 100%;animation:sheen 1.15s ease-in-out infinite}",
      "html.is-reveal .panel::after{animation:veil-out .36s ease forwards;background:#ffffff}",
      "html.is-loading::before,html.is-refresh::before{content:'';position:fixed;top:0;left:0;z-index:30;width:36%;height:2px;background:#2f6bff;animation:loadbar 1s ease-in-out infinite}",
      "@keyframes sheen{from{background-position:100% 0}to{background-position:-100% 0}}",
      "@keyframes loadbar{from{transform:translateX(-120%)}to{transform:translateX(320%)}}",
      "@keyframes veil-out{from{opacity:1}to{opacity:0}}"
    ].join("");
    document.head.appendChild(style);
  }

  function settleLoading(mine) {
    if (!materialBoard || mine !== ticket) return;
    const root = document.documentElement;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (mine !== ticket) return;
      const first = !seenLoad;
      seenLoad = true;
      root.classList.remove("is-loading", "is-refresh");
      root.classList.add("is-ready");
      if (!first) return;
      root.classList.add("is-reveal");
      setTimeout(() => root.classList.remove("is-reveal"), 400);
    }));
  }

  async function runDataset(datasetId, params, signal) {
    const mine = ++ticket;
    const root = document.documentElement;
    if (materialBoard) {
      ensureLoadStyle();
      root.classList.add(seenLoad ? "is-refresh" : "is-loading");
    }
    try {
      const res = await fetch("/api/datasets/" + datasetId + "/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params || {}),
        signal
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error("数据集 " + datasetId + " 失败 HTTP " + res.status + (text ? ": " + text.slice(0, 200) : ""));
      }
      const body = await res.json();
      return {
        columns: body.columns || [],
        rows: body.rows || [],
        truncated: !!body.truncated
      };
    } finally {
      settleLoading(mine);
    }
  }

  if (materialBoard) {
    ensureLoadStyle();
    document.documentElement.classList.add("is-loading");
  }

  global.QueryApi = { runDataset };
})(typeof window !== "undefined" ? window : globalThis);