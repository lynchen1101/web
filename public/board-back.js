(function () {
  if (new URLSearchParams(location.search).get("from") !== "reports") return;
  const style = document.createElement("style");
  style.textContent =
    ".board-back{position:fixed;top:16px;right:16px;z-index:50;display:flex;align-items:center;justify-content:center;width:40px;height:40px;padding:0;border-radius:50%;border:1px solid rgba(15,23,42,.12);background:#fff;color:#0f172a;box-shadow:0 4px 14px rgba(15,23,42,.18);cursor:pointer}" +
    ".board-back:hover{background:#f1f5f9}";
  document.head.appendChild(style);
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "board-back";
  btn.title = "返回报表";
  btn.setAttribute("aria-label", "返回报表");
  btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M14.5 6.5 9 12l5.5 5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  btn.addEventListener("click", function () {
    location.href = "/reports";
  });
  document.body.appendChild(btn);
})();
