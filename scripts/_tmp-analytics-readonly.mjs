/** READ-ONLY: summarize analytics_v1 lead fields (no secrets). */
import fs from "fs";
import path from "path";
import pg from "pg";
import { fileURLToPath } from "url";
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
function loadEnv(file) {
  const out = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const i = line.indexOf("=");
    if (i < 0) continue;
    let v = line.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[line.slice(0, i).trim()] = v;
  }
  return out;
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = loadEnv(path.join(root, ".env"));
const url = env.SOURCE_DATABASE_URL || env.DATABASE_URL;
const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await c.connect();
const row = await c.query(`select value from "SiteSetting" where key='analytics_v1'`);
if (!row.rows[0]) {
  console.log(JSON.stringify({ has_analytics_v1: false }));
  await c.end();
  process.exit(0);
}
const data = JSON.parse(row.rows[0].value);
const events = Array.isArray(data.leadEvents) ? data.leadEvents : [];
console.log(
  JSON.stringify(
    {
      has_analytics_v1: true,
      totalViews: data.totalViews || 0,
      totalCalls: data.totalCalls || 0,
      totalWa: data.totalWa || 0,
      leadEvents_count: events.length,
      leadEvents_newest: events[0] || null,
      days_with_calls_or_wa: Object.entries(data.days || {})
        .filter(([, d]) => (d.calls || 0) + (d.wa || 0) > 0)
        .map(([day, d]) => ({ day, calls: d.calls || 0, wa: d.wa || 0, paths: Object.keys(d.paths || {}).length })),
    },
    null,
    2
  )
);
await c.end();
