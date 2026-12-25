/**
 * 注册运营一致性报表数据集。
 * 用法：report-studio 已启动；node scripts/register-ops-datasets.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = process.env.REPORT_STUDIO_URL || "http://127.0.0.1:8086";
const REPORT_ID = 15;
const outDir = dirname(fileURLToPath(import.meta.url));

function loadSql(file) {
  return readFileSync(join(outDir, "sql", file), "utf8")
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .trim();
}

const DEFS = [
  { key: "periods", name: "ops_consistency_periods", sql: loadSql("ops-consistency-periods.sql") },
  { key: "buckets", name: "ops_consistency_buckets", sql: loadSql("ops-consistency-buckets.sql") },
  { key: "top5", name: "ops_consistency_gross_top5", sql: loadSql("ops-consistency-gross-top5.sql") },
  { key: "details", name: "ops_consistency_details", sql: loadSql("ops-consistency-details.sql") },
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

async function upsertDataset(def, datasourceId, existingByName) {
  const payload = { name: def.name, datasourceId, sql: def.sql, kind: "sql" };
  const found = existingByName.get(def.name);
  if (found) {
    const res = await fetch(`${BASE}/api/datasets/${found.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`update ${def.name} ${res.status} ${await res.text()}`);
    return { ...found, name: def.name };
  }
  const res = await fetch(`${BASE}/api/datasets`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`create ${def.name} ${res.status} ${await res.text()}`);
  return res.json();
}

async function attach(datasetId) {
  const res = await fetch(`${BASE}/api/reports/${REPORT_ID}/datasets`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ datasetId }),
  });
  if (!res.ok && res.status !== 409) {
    throw new Error(`attach ${datasetId} ${res.status} ${await res.text()}`);
  }
}

const datasources = await listDatasources();
const ds = datasources.find((d) => /华为|themetis/i.test(d.name)) || datasources[0];
if (!ds) throw new Error("无可用数据源");

const datasets = await listDatasets();
const byName = new Map(datasets.map((d) => [d.name, d]));
const ids = {};
for (const def of DEFS) {
  const saved = await upsertDataset(def, ds.id, byName);
  ids[def.key] = saved.id;
  await attach(saved.id);
  console.log(def.key, "->", saved.id, def.name);
}

writeFileSync(join(outDir, "ops-dataset-ids.json"), JSON.stringify(ids, null, 2), "utf8");
console.log("wrote ops-dataset-ids.json");
