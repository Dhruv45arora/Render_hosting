/**
 * ALTER each public table/sequence owner to aroracars_app (no REASSIGN OWNED),
 * grant privileges, reset sequences, verify counts vs Neon.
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
        resolve({ code, stdout, stderr });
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

const fixSql = `
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    EXECUTE format('ALTER TABLE public.%I OWNER TO ${dbUser}', r.tablename);
  END LOOP;
  FOR r IN SELECT sequence_name FROM information_schema.sequences WHERE sequence_schema = 'public'
  LOOP
    EXECUTE format('ALTER SEQUENCE public.%I OWNER TO ${dbUser}', r.sequence_name);
  END LOOP;
  FOR r IN
    SELECT c.relname AS idx
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'i' AND pg_get_userbyid(c.relowner) = '${dbAdmin}'
  LOOP
    EXECUTE format('ALTER INDEX public.%I OWNER TO ${dbUser}', r.idx);
  END LOOP;
END $$;

GRANT USAGE, CREATE ON SCHEMA public TO ${dbUser};
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO ${dbUser};
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO ${dbUser};
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO ${dbUser};
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO ${dbUser};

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
    EXECUTE format('SELECT setval(%L, %s, true)', 'public.' || r.seq, greatest(m, 1));
  END LOOP;
END $$;

SELECT 'OWNERS=' || string_agg(c.relname || ':' || pg_get_userbyid(c.relowner), ',' ORDER BY c.relname)
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r';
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
WHERE constraint_schema = 'public' AND constraint_type = 'FOREIGN KEY';
SELECT 'PK=' || count(*)::text FROM information_schema.table_constraints
WHERE constraint_schema = 'public' AND constraint_type = 'PRIMARY KEY';
SELECT sequencename || '=' || coalesce(last_value::text, 'null')
FROM pg_sequences WHERE schemaname = 'public' ORDER BY 1;
`;

const adminCountSql = `
DO $$
DECLARE r record; c bigint;
BEGIN
  RAISE NOTICE 'ADMIN_BEGIN_COUNTS';
  FOR r IN SELECT tablename AS table_name FROM pg_tables WHERE schemaname='public' ORDER BY 1
  LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', r.table_name) INTO c;
    RAISE NOTICE 'ADMIN_COUNT % %', r.table_name, c;
  END LOOP;
END $$;
SELECT 'ADMIN_FK=' || count(*)::text FROM pg_constraint c
JOIN pg_namespace n ON n.oid = c.connamespace WHERE n.nspname='public' AND c.contype='f';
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

await exec(conn, `cat > /tmp/aroracars_fix.sql <<'EOF'\n${fixSql}\nEOF`);
await exec(conn, `cat > /tmp/aroracars_counts.sql <<'EOF'\n${countSql}\nEOF`);
await exec(conn, `cat > /tmp/aroracars_admin_counts.sql <<'EOF'\n${adminCountSql}\nEOF`);

const adminPre = await exec(
  conn,
  `docker cp /tmp/aroracars_admin_counts.sql postgres:/tmp/a.sql && docker exec -e PGPASSWORD=${q(dbPassword)} postgres psql -U ${dbAdmin} -d ${dbName} -f /tmp/a.sql`
);

const fix = await exec(
  conn,
  `docker cp /tmp/aroracars_fix.sql postgres:/tmp/aroracars_fix.sql && docker exec -e PGPASSWORD=${q(dbPassword)} postgres psql -U ${dbAdmin} -d ${dbName} -v ON_ERROR_STOP=1 -f /tmp/aroracars_fix.sql`
);

const counts = await exec(
  conn,
  `docker cp /tmp/aroracars_counts.sql postgres:/tmp/aroracars_counts.sql && docker exec -e PGPASSWORD=${q(dbPassword)} postgres psql -U ${dbUser} -d ${dbName} -v ON_ERROR_STOP=1 -f /tmp/aroracars_counts.sql`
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
await src.end();

function parseCounts(text, prefix) {
  const out = {};
  const re = new RegExp(`NOTICE:\\s+${prefix}\\s+(\\S+)\\s+(\\d+)`, "g");
  let m;
  while ((m = re.exec(text || ""))) out[m[1]] = Number(m[2]);
  return out;
}

const vpsAdmin = parseCounts(adminPre.stdout, "ADMIN_COUNT");
const vpsApp = parseCounts(counts.stdout, "COUNT");
const comparison = tables.map((t) => ({
  table: t,
  neon: neon[t],
  vps_admin: vpsAdmin[t] ?? null,
  vps_app: vpsApp[t] ?? null,
  match: neon[t] === vpsApp[t],
}));

const report = {
  admin_pre_code: adminPre.code,
  fix_code: fix.code,
  fix_tail: ((fix.stdout || "") + "\n" + (fix.stderr || "")).slice(-2000).replaceAll(dbPassword, "***"),
  counts_code: counts.code,
  vps_fk: ((counts.stdout || "").match(/FK=(\d+)/) || [])[1] || null,
  vps_pk: ((counts.stdout || "").match(/PK=(\d+)/) || [])[1] || null,
  neon_fk: neonFk,
  neon_total: Object.values(neon).reduce((a, b) => a + b, 0),
  vps_admin_total: Object.values(vpsAdmin).reduce((a, b) => a + b, 0),
  vps_app_total: Object.values(vpsApp).reduce((a, b) => a + b, 0),
  comparison,
  all_counts_match: comparison.every((x) => x.match),
  sequences: (counts.stdout || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /_id_seq=/.test(l)),
};

fs.mkdirSync(path.join(root, "docs", "migrations"), { recursive: true });
fs.writeFileSync(path.join(root, "docs", "migrations", "neon-to-vps-verify.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
conn.end();
process.exit(report.all_counts_match && report.fix_code === 0 && Number(report.vps_fk) === neonFk ? 0 : 2);
