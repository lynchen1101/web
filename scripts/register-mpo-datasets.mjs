/**
 * 在 report-studio 注册 9 个运营看板数据集（除急单外主数据均查 themetis_data；急单为 themetis_report board）。
 * 用法：report-studio 已启动于 8086；node scripts/register-mpo-datasets.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = process.env.REPORT_STUDIO_URL || "http://127.0.0.1:8086";
const outDir = dirname(fileURLToPath(import.meta.url));

const BOARD_SELECT = (table) => `select
  grain,
  series_key,
  bucket_key,
  sort_no,
  metric_num,
  metric_num2,
  metric_text,
  attrs::text as attrs
from themetis_report.${table}
where filter_start_date <= cast(:end_date as date)
  and filter_end_date >= cast(:start_date as date)
  and (
    cast(:organization_code as text) is null
    or organization_code = cast(:organization_code as text)
  )
order by grain, sort_no, bucket_key, series_key`;

function loadSql(file) {
  return readFileSync(join(outDir, "sql", file), "utf8")
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .trim();
}
const ACCURACY_SQL = loadSql("mrp_jit_ok_rate-dataset.sql");
const ACCURACY_ORGS_SQL = loadSql("mrp_jit_ok_rate-orgs-dataset.sql");
const ACCURACY_PERIODS_SQL = loadSql("mrp_jit_ok_rate-periods-dataset.sql");
const PR_RELEASE_SQL = loadSql("mrp_pr_release_rate-dataset.sql");
const PR_PLANNER_TREND_SQL = loadSql("mrp_pr_release_rate-planner-trend-dataset.sql");
const PR_ORGS_SQL = loadSql("mrp_pr_release_rate-orgs-dataset.sql");
const CALL_RELEASE_SQL = loadSql("jit_call_release-dataset.sql");
const CALL_ORGS_SQL = loadSql("jit_call_release-orgs-dataset.sql");
const FORECAST_LV1_SQL = loadSql("mpo_forecast_release-dataset.sql");
const FORECAST_LV2_SQL = loadSql("mpo_forecast_release-lv2-dataset.sql");
const FORECAST_LV3_SQL = loadSql("mpo_forecast_release-lv3-dataset.sql");
const FORECAST_ORGS_SQL = loadSql("mpo_forecast_release-orgs-dataset.sql");
const WAVE_SQL = loadSql("mrp_plan_wave_rate-dataset.sql");
const WAVE_ORGS_SQL = loadSql("mrp_plan_wave_rate-orgs-dataset.sql");
const FULFILL_SQL = loadSql("mpo_demand_fulfill_rate-dataset.sql");
const COMMIT_SQL = loadSql("mpo_commit_achieve_rate-dataset.sql");
const COMMIT_ORGS_SQL = loadSql("mpo_commit_achieve_rate-orgs-dataset.sql");
const MANUAL_RP_SQL = loadSql("mpo_manual_rp-dataset.sql");
const MANUAL_RP_ORGS_SQL = loadSql("mpo_manual_rp-orgs-dataset.sql");
const MANUAL_RP_PERIODS_SQL = loadSql("mpo_manual_rp-periods-dataset.sql");

const DEFS = [
  {
    key: "pr",
    name: "mrp_pr_release_rate",
    sql: PR_RELEASE_SQL,
    legacyName: "mpo_pr_release",
    fixedId: 7
  },
  { key: "pr_orgs", name: "mrp_pr_release_rate_orgs", sql: PR_ORGS_SQL },
  {
    key: "pr_planner_trend",
    name: "mrp_pr_release_rate_planner_trend",
    sql: PR_PLANNER_TREND_SQL,
    legacyName: "mrp_pr_release_rate_multi"
  },
  { key: "forecast", name: "mpo_forecast_release", sql: FORECAST_LV1_SQL, fixedId: 8 },
  {
    key: "forecast_lv2",
    name: "mpo_forecast_release_lv2",
    sql: FORECAST_LV2_SQL,
    legacyName: "mpo_forecast_release_lv2"
  },
  {
    key: "forecast_lv3",
    name: "mpo_forecast_release_lv3",
    sql: FORECAST_LV3_SQL,
    legacyName: "mpo_forecast_release_lv3"
  },
  { key: "forecast_orgs", name: "mpo_forecast_release_orgs", sql: FORECAST_ORGS_SQL, fixedId: 281 },
  {
    key: "call",
    name: "jit_call_release_rate",
    sql: CALL_RELEASE_SQL,
    legacyName: "mpo_call_release",
    fixedId: 9
  },
  { key: "call_orgs", name: "jit_call_release_rate_orgs", sql: CALL_ORGS_SQL },
  { key: "urgent", name: "mpo_urgent_qty", sql: BOARD_SELECT("mpo_urgent_qty") },
  {
    key: "wave",
    name: "mrp_plan_wave_rate",
    sql: WAVE_SQL,
    legacyName: "mpo_plan_wave_rate",
    fixedId: 11
  },
  { key: "wave_orgs", name: "mrp_plan_wave_rate_orgs", sql: WAVE_ORGS_SQL },
  {
    key: "fulfill",
    name: "mpo_demand_fulfill_rate",
    sql: FULFILL_SQL,
    legacyName: "mpo_demand_fulfill_rate",
    fixedId: 12
  },
  {
    key: "commit",
    name: "mpo_commit_achieve_rate",
    sql: COMMIT_SQL,
    legacyName: "mpo_commit_achieve_rate",
    fixedId: 13
  },
  { key: "commit_orgs", name: "mpo_commit_achieve_rate_orgs", sql: COMMIT_ORGS_SQL },
  {
    key: "manual_rp",
    name: "mpo_manual_rp_stat",
    sql: MANUAL_RP_SQL,
    legacyName: "mpo_manual_rp_stat",
    fixedId: 14
  },
  { key: "manual_rp_orgs", name: "mpo_manual_rp_orgs", sql: MANUAL_RP_ORGS_SQL },
  {
    key: "manual_rp_periods",
    name: "mpo_manual_rp_periods",
    sql: MANUAL_RP_PERIODS_SQL,
    legacyName: "mpo_manual_rp_periods"
  },
  {
    key: "mrp_accuracy",
    name: "mrp_jit_ok_rate",
    sql: ACCURACY_SQL,
    legacyName: "mpo_mrp_accuracy",
    fixedId: 6
  },
  {
    key: "mrp_accuracy_orgs",
    name: "mrp_jit_ok_rate_orgs",
    sql: ACCURACY_ORGS_SQL,
    legacyName: "mpo_mrp_accuracy_orgs",
    fixedId: 299
  },
  {
    key: "mrp_accuracy_periods",
    name: "mrp_jit_ok_rate_periods",
    sql: ACCURACY_PERIODS_SQL,
    legacyName: "mpo_mrp_accuracy_periods"
  }
];

async function listDatasets() {
  const res = await fetch(`${BASE}/api/datasets`);
  if (!res.ok) throw new Error("list datasets " + res.status);
  return res.json();
}

async function listDatasources() {
  const res = await fetch(`${BASE}/api/datasources`);
  if (!res.ok) throw new Error("list datasources " + res.status);
  return res.json();
}

async function upsertDataset(def, datasourceId, existingByName, existingById) {
  const payload = { name: def.name, datasourceId, sql: def.sql, kind: "sql" };
  const foundById =
    def.fixedId != null && existingById.get(def.fixedId) ? existingById.get(def.fixedId) : null;
  const found =
    foundById ||
    existingByName.get(def.name) ||
    (def.legacyName ? existingByName.get(def.legacyName) : null);
  if (found) {
    const res = await fetch(`${BASE}/api/datasets/${found.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(`update ${def.name} ${res.status} ${await res.text()}`);
    return { ...found, name: def.name };
  }
  const res = await fetch(`${BASE}/api/datasets`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error(`create ${def.name} ${res.status} ${await res.text()}`);
  const body = await res.json();
  return body;
}

const datasources = await listDatasources();
const ds = datasources.find((d) => /华为|themetis|report/i.test(d.name)) || datasources[0];
if (!ds) throw new Error("无可用数据源，请先在 report-studio 配置 JDBC（currentSchema=themetis_report）");

const datasets = await listDatasets();
const byName = new Map(datasets.map((d) => [d.name, d]));
const byId = new Map(datasets.map((d) => [d.id, d]));

const ids = {};
for (const def of DEFS) {
  const saved = await upsertDataset(def, ds.id, byName, byId);
  ids[def.key] = saved.id;
  console.log(def.key, "->", saved.id, def.name);
}

const webConfig = `/* generated by scripts/register-mpo-datasets.mjs */
(function (global) {
  global.MpoDataConfig = {
    datasets: ${JSON.stringify(ids, null, 4).replace(/"(\w+)":/g, "$1:")}
  };
})(typeof window !== "undefined" ? window : globalThis);
`;

const webPath = join(outDir, "..", "public", "material-plan-ops", "data-config.js");
writeFileSync(webPath, webConfig, "utf8");
writeFileSync(join(outDir, "mpo-dataset-ids.json"), JSON.stringify(ids, null, 2), "utf8");
console.log("wrote", webPath);