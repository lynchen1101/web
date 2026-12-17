/**
 * 物料计划准确率：请求参数 ↔ themetis_data.mrp_business_jit_ok_rate
 */
(function (global) {
  const TABLE = "themetis_data.mrp_business_jit_ok_rate";

  function periodFromPage() {
    const el = document.getElementById("f-period");
    return (el && el.value) || "";
  }

  function orgFromPage() {
    const el = document.getElementById("f-org");
    return (el && el.value) || "";
  }

  function buildRunBody(figureCode) {
    const body = {
      planning_period_code: periodFromPage(),
      figure_code: figureCode || "DUN-WEEK"
    };
    const org = orgFromPage();
    if (org) body.organization_code = org;
    return body;
  }

  global.MpoMrpAccuracyQuery = {
    TABLE,
    buildRunBody,
    periodFromPage,
    orgFromPage
  };
})(typeof window !== "undefined" ? window : globalThis);