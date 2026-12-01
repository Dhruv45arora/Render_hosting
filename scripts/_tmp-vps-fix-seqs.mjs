import { Client } from "ssh2";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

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
function exec(conn, cmd) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let stdout = "",
        stderr = "";
      stream.on("data", (d) => (stdout += d.toString()));
      stream.stderr.on("data", (d) => (stderr += d.toString()));
      stream.on("close", (code) => resolve({ code, stdout, stderr, all: stdout + stderr }));
    });
  });
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = loadEnv(path.join(root, ".env"));
const sql = `
DO $$
DECLARE r record; m bigint; reg regclass;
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
    reg := to_regclass(format('%I.%I', 'public', r.seq));
    IF reg IS NULL THEN
      RAISE EXCEPTION 'missing sequence %', r.seq;
    END IF;
    PERFORM setval(reg, greatest(m, 1), true);
  END LOOP;
END $$;
SELECT sequencename || '=' || last_value::text FROM pg_sequences WHERE schemaname='public' ORDER BY 1;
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

await exec(conn, `cat > /tmp/seqfix2.sql <<'EOF'\n${sql}\nEOF`);
const r = await exec(
  conn,
  `docker cp /tmp/seqfix2.sql postgres:/tmp/seqfix2.sql && docker exec -e PGPASSWORD=${q(env.DB_PASSWORD)} postgres psql -U ${env.DB_ADMIN || "platform_admin"} -d ${env.DB_NAME || "aroracars_db"} -v ON_ERROR_STOP=1 -f /tmp/seqfix2.sql`
);
console.log(JSON.stringify({ code: r.code, out: r.all.replaceAll(env.DB_PASSWORD, "***").slice(-2000) }, null, 2));
conn.end();
process.exit(r.code === 0 ? 0 : 2);
