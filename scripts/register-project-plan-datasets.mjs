/**
 * 注册项目计划一览表数据集。
 * 用法：report-studio 已启动；node scripts/register-project-plan-datasets.mjs
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = process.env.REPORT_STUDIO_URL || "http://127.0.0.1:8086";
const outDir = dirname(fileURLToPath(import.meta.url));

function loadSql(file) {
  return readFileSync(join(outDir, "sql", file), "utf8")
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .trim();
}

const DEFS = [
  { name: "project_plan_periods", sql: loadSql("project-plan-periods.sql") },
  { name: "project_plan_projects", sql: loadSql("project-plan-projects.sql") },
  { name: "project_plan_rows", sql: loadSql("project-plan-rows.sql") },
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
    return found.id;
  }
  const res = await fetch(`${BASE}/api/datasets`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`create ${def.name} ${res.status} ${await res.text()}`);
  return (await res.json()).id;
}

const datasources = await listDatasources();
const ds = datasources.find((d) => /华为|themetis/i.test(d.name)) || datasources[0];
if (!ds) throw new Error("无可用数据源");

const datasets = await listDatasets();
const byName = new Map(datasets.map((d) => [d.name, d]));
for (const def of DEFS) {
  const id = await upsertDataset(def, ds.id, byName);
  console.log(def.name, "->", id);
}
