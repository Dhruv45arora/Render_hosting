/**
 * On VPS: dump Neon (PG18 client) → restore into aroracars_db (PG17).
 * Never prints secrets. Does not modify Neon. No DNS/cutover.
 *
 * Env: VPS_HOST, VPS_PASSWORD, DB_PASSWORD,
 *      SOURCE_DATABASE_URL (or loaded from .env),
 *      DB_NAME=aroracars_db, DB_USER=aroracars_app, DB_ADMIN=platform_admin
 */
import { Client } from "ssh2";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

function must(n) {
  const v = process.env[n];
  if (!v) throw new Error(`Missing ${n}`);
  return v;
}
function q(s) {
  return `'${String(s).replace(/'/g, `'\"'\"'`)}'`;
}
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
function redact(s) {
  let t = String(s || "");
  for (const k of ["VPS_PASSWORD", "DB_PASSWORD", "SOURCE_PASS"]) {
    if (process.env[k]) t = t.replaceAll(process.env[k], "***");
  }
  return t;
}
function exec(conn, cmd, timeoutMs = 600000) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, { maxBuffer: 64 * 1024 * 1024 }, (err, stream) => {
      if (err) return reject(err);
      let stdout = "";
      let stderr = "";
      const timer = setTimeout(() => {
        try {
          stream.close();
        } catch {}
        reject(new Error(`Timeout after ${timeoutMs}ms`));
      }, timeoutMs);
      stream.on("data", (d) => (stdout += d.toString()));
      stream.stderr.on("data", (d) => (stderr += d.toString()));
      stream.on("close", (code) => {
        clearTimeout(timer);
        resolve({ code, stdout, stderr });
      });
    });
  });
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envFile = loadEnv(path.join(root, ".env"));
for (const [k, v] of Object.entries(envFile)) {
  if (process.env[k] == null || process.env[k] === "") process.env[k] = v;
}

const sourceUrl = process.env.SOURCE_DATABASE_URL || process.env.DATABASE_URL;
if (!sourceUrl) throw new Error("Missing SOURCE_DATABASE_URL");

const su = new URL(sourceUrl);
const sourceHost = su.hostname.replace("-pooler", "");
const sourcePort = su.port || "5432";
const sourceDb = (su.pathname.replace(/^\//, "") || "neondb").split("?")[0];
const sourceUser = decodeURIComponent(su.username);
const sourcePass = decodeURIComponent(su.password);
process.env.SOURCE_PASS = sourcePass;

const dbName = process.env.DB_NAME || "aroracars_db";
const dbUser = process.env.DB_USER || "aroracars_app";
const dbAdmin = process.env.DB_ADMIN || "platform_admin";
const dbPassword = must("DB_PASSWORD");
const dumpPath = "/tmp/aroracars_neon_public.sql";

const conn = new Client();
await new Promise((resolve, reject) => {
  conn
    .on("ready", resolve)
    .on("error", reject)
    .connect({
      host: must("VPS_HOST"),
      username: process.env.VPS_USER || "root",
      password: must("VPS_PASSWORD"),
      readyTimeout: 30000,
    });
});

const steps = [];
function logStep(name, r) {
  const entry = {
    name,
    code: r.code,
    stdout: redact(r.stdout).trim().slice(0, 2500),
    stderr: redact(r.stderr).trim().slice(0, 2500),
  };
  steps.push(entry);
  console.log(JSON.stringify({ step: name, code: r.code, ok: r.code === 0 }));
  return entry;
}

// 1) Pull dump client matching Neon major
logStep(
  "pull_postgres18",
  await exec(conn, "docker pull postgres:18-bookworm 2>&1 | tail -5", 300000)
);

// 2) Dump Neon public schema (read-only)
{
  const dumpCmd = [
    `rm -f ${dumpPath}`,
    `&& docker run --rm`,
    `-e PGPASSWORD=${q(sourcePass)}`,
    `-e PGSSLMODE=require`,
    `postgres:18-bookworm`,
    `pg_dump -h ${sourceHost} -p ${sourcePort} -U ${sourceUser} -d ${sourceDb}`,
    `--no-owner --no-acl --clean --if-exists --schema=public --format=plain`,
    `> ${dumpPath}`,
    `&& wc -c ${dumpPath}`,
    `&& grep -c "CREATE TABLE" ${dumpPath}`,
  ].join(" ");
  const r = await exec(conn, dumpCmd, 600000);
  logStep("neon_pg_dump", r);
  if (r.code !== 0) {
    console.log(JSON.stringify({ stopped: true, reason: "neon_pg_dump_failed", steps }, null, 2));
    conn.end();
    process.exit(1);
  }
}

// 3) Pre-restore version check
logStep(
  "dest_version",
  await exec(
    conn,
    `docker exec -e PGPASSWORD=${q(dbPassword)} postgres psql -U ${dbAdmin} -d ${dbName} -tAc "show server_version"`
  )
);

// 4) Restore via docker exec (local socket auth — TCP to hostname failed for admin)
{
  const restoreCmd = [
    `docker cp ${dumpPath} postgres:/tmp/aroracars_neon_public.sql`,
    `&& docker exec -e PGPASSWORD=${q(dbPassword)} postgres`,
    `psql -U ${dbAdmin} -d ${dbName} -v ON_ERROR_STOP=1 -f /tmp/aroracars_neon_public.sql`,
    `&& docker exec postgres rm -f /tmp/aroracars_neon_public.sql`,
  ].join(" ");
  const r = await exec(conn, restoreCmd, 600000);
  logStep("restore_psql", r);
  if (r.code !== 0) {
    console.log(
      JSON.stringify(
        {
          stopped: true,
          reason: "restore_failed",
          hint: "If version errors appear, fall back to logical schema+data copy (Neon PG18 → VPS PG17)",
          steps,
        },
        null,
        2
      )
    );
    conn.end();
    process.exit(2);
  }
}

// 5) Reassign ownership to dedicated app user
{
  const r = await exec(
    conn,
    [
      `docker exec -e PGPASSWORD=${q(dbPassword)} postgres psql -U ${dbAdmin} -d ${dbName} -v ON_ERROR_STOP=1 <<'SQL'`,
      `REASSIGN OWNED BY ${dbAdmin} TO ${dbUser};`,
      `GRANT ALL ON ALL TABLES IN SCHEMA public TO ${dbUser};`,
      `GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO ${dbUser};`,
      `GRANT USAGE, CREATE ON SCHEMA public TO ${dbUser};`,
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO ${dbUser};`,
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO ${dbUser};`,
      `SQL`,
    ].join("\n")
  );
  logStep("reassign_owner", r);
}

// 6) Verify counts as app user (exact)
{
  const countCmd = `docker exec -e PGPASSWORD=${q(dbPassword)} postgres psql -U ${dbUser} -d ${dbName} -v ON_ERROR_STOP=1 -At <<'SQL'
SELECT table_name || '=' || (
  xpath('/row/c/text()', query_to_xml(format('select count(*)::text as c from %I.%I', table_schema, table_name), false, true, ''))
)[1]::text
FROM information_schema.tables
WHERE table_schema='public' AND table_type='BASE TABLE'
ORDER BY table_name;
SQL`;
  logStep("dest_counts", await exec(conn, countCmd));
}

{
  const seqCmd = `docker exec -e PGPASSWORD=${q(dbPassword)} postgres psql -U ${dbUser} -d ${dbName} -tAc "select json_agg(row_to_json(s)) from (select sequencename, last_value from pg_sequences where schemaname='public' order by 1) s;"`;
  logStep("dest_sequences", await exec(conn, seqCmd));
}

{
  const fkCmd = `docker exec -e PGPASSWORD=${q(dbPassword)} postgres psql -U ${dbUser} -d ${dbName} -tAc "select count(*) from information_schema.table_constraints where constraint_schema='public' and constraint_type='FOREIGN KEY';"`;
  logStep("dest_fk_count", await exec(conn, fkCmd));
}

// cleanup dump file on VPS
logStep("cleanup_dump", await exec(conn, `rm -f ${dumpPath}; echo cleaned`));

console.log(JSON.stringify({ done: true, steps }, null, 2));
conn.end();
