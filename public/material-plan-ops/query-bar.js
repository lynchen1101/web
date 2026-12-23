/**
 * @deprecated 壳顶栏不再使用；各看板页在 iframe 内自行挂载查询条件。
 */
(function () {
  window.MpoQueryBar = {
    readFilters: () => ({}),
    queryStringFromFilters: () => "embed=1"
  };
})();