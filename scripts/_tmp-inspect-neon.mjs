/**
 * Read-only Neon inspect. Never prints connection strings or passwords.
 */
import fs from "fs";
import pg from "pg";

process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

function loadEnv(file) {
  const out = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const i = line.indexOf("=");
    if (i < 0) continue;
    let v = line.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    out[line.slice(0, i).trim()] = v;
  }
  return out;
}

import path from "path";
import { fileURLToPath } from "url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = loadEnv(path.join(root, ".env"));
const url = env.SOURCE_DATABASE_URL || env.DATABASE_URL;
if (!url) {
  console.error("Missing SOURCE_DATABASE_URL / DATABASE_URL");
  process.exit(1);
}

const c = new pg.Client({
  connectionString: url,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 30000,
});

await c.connect();
const version = (await c.query("select version()")).rows[0].version;
const server = (await c.query("show server_version")).rows[0].server_version;
const tables = (
  await c.query(`
  select table_name from information_schema.tables
  where table_schema='public' and table_type='BASE TABLE'
  order by 1`)
).rows.map((r) => r.table_name);

const counts = [];
for (const table of tables) {
  const r = await c.query(`select count(*)::bigint as c from public."${table}"`);
  counts.push({ table, rows: Number(r.rows[0].c) });
}

const sequences = (
  await c.query(`
  select sequencename, last_value
  from pg_sequences where schemaname='public' order by 1`)
).rows;

const fks = (
  await c.query(`
  select count(*)::int as c from information_schema.table_constraints
  where constraint_schema='public' and constraint_type='FOREIGN KEY'`)
).rows[0].c;

console.log(
  JSON.stringify(
    {
      server_version: server,
      version_line: version,
      tableCount: tables.length,
      totalRows: counts.reduce((a, b) => a + b.rows, 0),
      fkCount: fks,
      counts,
      sequences,
    },
    null,
    2
  )
);
await c.end();
