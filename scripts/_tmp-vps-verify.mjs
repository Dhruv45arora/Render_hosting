/**
 * Compare Neon vs VPS aroracars_db — counts, FKs, sequences. No secrets printed.
 */
import { Client } from "ssh2";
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
function q(s) {
  return `'${String(s).replace(/'/g, `'\"'\"'`)}'`;
}
function exec(conn, cmd, timeoutMs = 120000) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let stdout = "",
        stderr = "";
      const t = setTimeout(() => reject(new Error("timeout")), timeoutMs);
      stream.on("data", (d) => (stdout += d.toString()));
      stream.stderr.on("data", (d) => (stderr += d.toString()));
      stream.on("close", (code) => {
        clearTimeout(t);
        resolve({ code, stdout, stderr });
      });
    });
  });
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = loadEnv(path.join(root, ".env"));
for (const [k, v] of Object.entries(env)) if (!process.env[k]) process.env[k] = v;

const sourceUrl = env.SOURCE_DATABASE_URL || env.DATABASE_URL;
const src = new pg.Client({ connectionString: sourceUrl, ssl: { rejectUnauthorized: false } });
await src.connect();

async function srcCounts() {
  const tables = (
    await src.query(`select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1`)
  ).rows.map((r) => r.table_name);
  const counts = {};
  for (const t of tables) {
    counts[t] = Number((await src.query(`select count(*)::bigint c from public."${t}"`)).rows[0].c);
  }
  const fk = Number(
    (await src.query(`select count(*)::int c from information_schema.table_constraints where constraint_schema='public' and constraint_type='FOREIGN KEY'`))
      .rows[0].c
  );
  const seqs = (
    await src.query(`select sequencename, last_value::text from pg_sequences where schemaname='public' order by 1`)
  ).rows;
  const pk = Number(
    (await src.query(`select count(*)::int c from information_schema.table_constraints where constraint_schema='public' and constraint_type='PRIMARY KEY'`))
      .rows[0].c
  );
  return { counts, fk, pk, seqs, version: (await src.query("show server_version")).rows[0].server_version };
}

const source = await srcCounts();
await src.end();

const conn = new Client();
await new Promise((r, j) =>
  conn
    .on("ready", r)
    .on("error", j)
    .connect({
      host: env.VPS_HOST,
      username: env.VPS_USER || "root",
      password: env.VPS_PASSWORD,
      readyTimeout: 30000,
    })
);

const dbPassword = env.DB_PASSWORD;
const dbUser = env.DB_USER || "aroracars_app";
const dbName = env.DB_NAME || "aroracars_db";
const dbAdmin = env.DB_ADMIN || "platform_admin";

const verifySql = `
SELECT 'VERSION=' || current_setting('server_version');
SELECT 'USER=' || current_user || ' DB=' || current_database();
SELECT 'TABLES=' || count(*)::text FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';
SELECT 'FK=' || count(*)::text FROM information_schema.table_constraints WHERE constraint_schema='public' AND constraint_type='FOREIGN KEY';
SELECT 'PK=' || count(*)::text FROM information_schema.table_constraints WHERE constraint_schema='public' AND constraint_type='PRIMARY KEY';
SELECT 'UQ=' || count(*)::text FROM information_schema.table_constraints WHERE constraint_schema='public' AND constraint_type='UNIQUE';
SELECT c.relname || '=' || n.nspname FROM pg_constraint x JOIN pg_class c ON c.oid=x.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE x.contype='f' AND n.nspname='public' ORDER BY 1;
`;

// write sql file on remote to avoid quoting hell
const remoteSql = "/tmp/aroracars_verify.sql";
const countLoop = `
DO $$
DECLARE r record; c bigint;
BEGIN
  RAISE NOTICE 'BEGIN_COUNTS';
  FOR r IN SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY 1
  LOOP
    EXECUTE format('select count(*) from public.%I', r.table_name) INTO c;
    RAISE NOTICE 'COUNT % %', r.table_name, c;
  END LOOP;
  RAISE NOTICE 'END_COUNTS';
END $$;
SELECT sequencename || '=' || coalesce(last_value::text,'null') FROM pg_sequences WHERE schemaname='public' ORDER BY 1;
`;

const put = await exec(
  conn,
  `cat > ${remoteSql} <<'EOF'\n${verifySql}\n${countLoop}\nEOF\nwc -c ${remoteSql}`
);

const run = await exec(
  conn,
  `docker cp ${remoteSql} postgres:${remoteSql} && docker exec -e PGPASSWORD=${q(dbPassword)} postgres psql -U ${dbUser} -d ${dbName} -v ON_ERROR_STOP=1 -f ${remoteSql} 2>&1`
);

const adminFk = await exec(
  conn,
  `docker exec -e PGPASSWORD=${q(dbPassword)} postgres psql -U ${dbAdmin} -d ${dbName} -tAc "select count(*) from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='public' and c.contype='f';" 2>&1`
);

const noticeCounts = {};
for (const line of (run.stdout || "").split(/\r?\n/)) {
  const m = line.match(/NOTICE:\s+COUNT\s+(\S+)\s+(\d+)/);
  if (m) noticeCounts[m[1]] = Number(m[2]);
}

const tables = Array.from(new Set([...Object.keys(source.counts), ...Object.keys(noticeCounts)])).sort();
const comparison = tables.map((t) => ({
  table: t,
  neon: source.counts[t] ?? null,
  vps: noticeCounts[t] ?? null,
  match: (source.counts[t] ?? null) === (noticeCounts[t] ?? null),
}));

const report = {
  neon_version: source.version,
  neon_fk: source.fk,
  neon_pk: source.pk,
  neon_total: Object.values(source.counts).reduce((a, b) => a + b, 0),
  vps_fk_as_app: (run.stdout.match(/^FK=(\d+)/m) || [])[1] || null,
  vps_fk_as_admin: (adminFk.stdout || "").trim(),
  vps_pk: (run.stdout.match(/^PK=(\d+)/m) || [])[1] || null,
  put_code: put.code,
  run_code: run.code,
  run_tail: (run.stdout || "").slice(-2500).replaceAll(dbPassword, "***"),
  comparison,
  all_counts_match: comparison.every((x) => x.match),
};

// Fix sequences if counts match but sequences empty: setval to max(id)
if (report.all_counts_match) {
  const fix = `
DO $$
DECLARE r record; m bigint;
BEGIN
  FOR r IN
    SELECT c.relname AS seq, t.relname AS tbl
    FROM pg_class c
    JOIN pg_depend d ON d.objid=c.oid
    JOIN pg_class t ON t.oid=d.refobjid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE c.relkind='S' AND n.nspname='public'
  LOOP
    EXECUTE format('select coalesce(max(id),1) from public.%I', r.tbl) INTO m;
    EXECUTE format('select setval(%L, %s, true)', 'public.'||r.seq, m);
  END LOOP;
END $$;
SELECT sequencename || '=' || last_value::text FROM pg_sequences WHERE schemaname='public' ORDER BY 1;
`;
  const fixFile = "/tmp/aroracars_fix_seq.sql";
  await exec(conn, `cat > ${fixFile} <<'EOF'\n${fix}\nEOF`);
  const fixRun = await exec(
    conn,
    `docker cp ${fixFile} postgres:${fixFile} && docker exec -e PGPASSWORD=${q(dbPassword)} postgres psql -U ${dbAdmin} -d ${dbName} -v ON_ERROR_STOP=1 -f ${fixFile} 2>&1`
  );
  report.sequence_fix = {
    code: fixRun.code,
    out: (fixRun.stdout || "").slice(-1500).replaceAll(dbPassword, "***"),
  };
}

fs.mkdirSync(path.join(root, "docs", "migrations"), { recursive: true });
const outPath = path.join(root, "docs", "migrations", "neon-to-vps-verify.json");
fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
console.log(`WROTE ${outPath}`);
conn.end();
