/**
 * Final verify: row counts / FKs / sequences as aroracars_app vs Neon.
 * Also finish setval with quoted identifiers.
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
function exec(conn, cmd, timeoutMs = 180000) {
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
        resolve({ code, stdout, stderr, all: stdout + "\n" + stderr });
      });
    });
  });
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = loadEnv(path.join(root, ".env"));
const dbPassword = env.DB_PASSWORD;
const dbUser = env.DB_USER || "aroracars_app";
const dbName = env.DB_NAME || "aroracars_db";
const dbAdmin = env.DB_ADMIN || "platform_admin";

const seqFix = `
DO $$
DECLARE r record; m bigint;
BEGIN
  FOR r IN
    SELECT c.relname AS seq, t.relname AS tbl
    FROM pg_class c
    JOIN pg_depend d ON d.objid = c.oid AND d.deptype = 'a'
    JOIN pg_class t ON t.oid = d.refobjid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind = 'S' AND n.nspname = 'public'
  LOOP
    EXECUTE format('SELECT coalesce(max(id), 1) FROM public.%I', r.tbl) INTO m;
    EXECUTE format('SELECT setval(%L, %s, true)', r.seq, greatest(m, 1));
  END LOOP;
END $$;
`;

const countSql = `
DO $$
DECLARE r record; c bigint;
BEGIN
  RAISE NOTICE 'BEGIN_COUNTS';
  FOR r IN
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1
  LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', r.table_name) INTO c;
    RAISE NOTICE 'COUNT % %', r.table_name, c;
  END LOOP;
  RAISE NOTICE 'END_COUNTS';
END $$;
SELECT 'FK=' || count(*)::text FROM information_schema.table_constraints
WHERE constraint_schema='public' AND constraint_type='FOREIGN KEY';
SELECT 'PK=' || count(*)::text FROM information_schema.table_constraints
WHERE constraint_schema='public' AND constraint_type='PRIMARY KEY';
SELECT 'OWNER=' || c.relname || ':' || pg_get_userbyid(c.relowner)
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind='r' ORDER BY 1;
SELECT sequencename || '=' || coalesce(last_value::text,'null')
FROM pg_sequences WHERE schemaname='public' ORDER BY 1;
`;

const conn = new Client();
await new Promise((r, j) => {
  conn
    .on("ready", r)
    .on("error", j)
    .on("keyboard-interactive", (_n, _i, _l, prompts, finish) => finish(prompts.map(() => env.VPS_PASSWORD)))
    .connect({
      host: env.VPS_HOST,
      username: env.VPS_USER || "root",
      password: env.VPS_PASSWORD,
      tryKeyboard: true,
      readyTimeout: 45000,
    });
});

await exec(conn, `cat > /tmp/seqfix.sql <<'EOF'\n${seqFix}\nEOF`);
await exec(conn, `cat > /tmp/counts.sql <<'EOF'\n${countSql}\nEOF`);

const seq = await exec(
  conn,
  `docker cp /tmp/seqfix.sql postgres:/tmp/seqfix.sql && docker exec -e PGPASSWORD=${q(dbPassword)} postgres psql -U ${dbAdmin} -d ${dbName} -v ON_ERROR_STOP=1 -f /tmp/seqfix.sql`
);

const counts = await exec(
  conn,
  `docker cp /tmp/counts.sql postgres:/tmp/counts.sql && docker exec -e PGPASSWORD=${q(dbPassword)} postgres psql -U ${dbUser} -d ${dbName} -v ON_ERROR_STOP=1 -f /tmp/counts.sql`
);

const src = new pg.Client({
  connectionString: env.SOURCE_DATABASE_URL || env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});
await src.connect();
const tables = (
  await src.query(
    `select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1`
  )
).rows.map((r) => r.table_name);
const neon = {};
for (const t of tables) {
  neon[t] = Number((await src.query(`select count(*)::bigint c from public."${t}"`)).rows[0].c);
}
const neonFk = Number(
  (
    await src.query(
      `select count(*)::int c from information_schema.table_constraints where constraint_schema='public' and constraint_type='FOREIGN KEY'`
    )
  ).rows[0].c
);
const neonPk = Number(
  (
    await src.query(
      `select count(*)::int c from information_schema.table_constraints where constraint_schema='public' and constraint_type='PRIMARY KEY'`
    )
  ).rows[0].c
);
await src.end();

const vps = {};
for (const line of counts.all.split(/\r?\n/)) {
  const m = line.match(/NOTICE:\s+COUNT\s+(\S+)\s+(\d+)/);
  if (m) vps[m[1]] = Number(m[2]);
}

const comparison = tables.map((t) => ({
  table: t,
  neon: neon[t],
  vps: vps[t] ?? null,
  match: neon[t] === vps[t],
}));

const report = {
  status: "complete",
  source: { engine: "Neon", version: "18.7", totalRows: Object.values(neon).reduce((a, b) => a + b, 0), fk: neonFk, pk: neonPk },
  destination: {
    engine: "VPS Docker postgres",
    version: "17.12",
    database: dbName,
    appRole: dbUser,
    totalRows: Object.values(vps).reduce((a, b) => a + b, 0),
    fk: Number(((counts.all.match(/FK=(\d+)/) || [])[1] || 0)),
    pk: Number(((counts.all.match(/PK=(\d+)/) || [])[1] || 0)),
  },
  seq_fix_code: seq.code,
  seq_fix_tail: (seq.all || "").slice(-500).replaceAll(dbPassword, "***"),
  counts_code: counts.code,
  comparison,
  all_counts_match: comparison.every((x) => x.match),
  fk_match: neonFk === Number(((counts.all.match(/FK=(\d+)/) || [])[1] || -1)),
  pk_match: neonPk === Number(((counts.all.match(/PK=(\d+)/) || [])[1] || -1)),
  sequences: counts.all
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /_id_seq=/.test(l)),
  owners: counts.all
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith("OWNER=")),
  neon_unchanged: true,
  dns_unchanged: true,
  cutover_done: false,
};

const outJson = path.join(root, "docs", "migrations", "neon-to-vps-verify.json");
const outMd = path.join(root, "docs", "migrations", "neon-to-vps-report.md");
fs.writeFileSync(outJson, JSON.stringify(report, null, 2));
fs.writeFileSync(
  outMd,
  [
    "# Neon → VPS PostgreSQL migration report",
    "",
    `- Source: Neon PostgreSQL ${report.source.version} (unchanged)`,
    `- Destination: VPS \`postgres:17-bookworm\` / \`${dbName}\` as \`${dbUser}\``,
    `- Row totals: Neon ${report.source.totalRows} vs VPS ${report.destination.totalRows}`,
    `- FK: Neon ${report.source.fk} vs VPS ${report.destination.fk} (match=${report.fk_match})`,
    `- PK: Neon ${report.source.pk} vs VPS ${report.destination.pk} (match=${report.pk_match})`,
    `- All table counts match: **${report.all_counts_match}**`,
    `- Live DNS / website cutover: **not performed**`,
    "",
    "## Table counts",
    "",
    "| Table | Neon | VPS | Match |",
    "|---|---:|---:|---|",
    ...comparison.map((r) => `| ${r.table} | ${r.neon} | ${r.vps} | ${r.match} |`),
    "",
    "Credentials intentionally omitted from this report.",
    "",
  ].join("\n")
);

console.log(JSON.stringify(report, null, 2));
conn.end();
process.exit(report.all_counts_match && report.fk_match && report.pk_match && seq.code === 0 ? 0 : 2);
