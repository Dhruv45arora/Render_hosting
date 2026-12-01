import { Client } from "ssh2";

function must(n) {
  const v = process.env[n];
  if (!v) throw new Error(`Missing ${n}`);
  return v;
}
function shSingleQuote(s) {
  return `'${String(s).replace(/'/g, `'\"'\"'`)}'`;
}
function redact(s) {
  return String(s || "")
    .replaceAll(must("DB_PASSWORD"), "***")
    .replaceAll(must("VPS_PASSWORD"), "***");
}
function exec(conn, cmd) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let stdout = "";
      let stderr = "";
      stream.on("data", (d) => (stdout += d.toString()));
      stream.stderr.on("data", (d) => (stderr += d.toString()));
      stream.on("close", (code) => resolve({ code, stdout, stderr }));
    });
  });
}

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

const cmds = [
  ["env", "docker exec postgres env | grep -E 'POSTGRES_|PG' | sed -E 's/(PASSWORD=).*/\\1***/'"],
  ["roles", `docker exec -e PGPASSWORD=${shSingleQuote(must("DB_PASSWORD"))} postgres psql -U aroracars_app -d aroracars_db -tAc "select rolname, rolsuper, rolcreaterole, rolcreatedb from pg_roles order by 1"`],
  ["whoami_caps", `docker exec -e PGPASSWORD=${shSingleQuote(must("DB_PASSWORD"))} postgres psql -U aroracars_app -d aroracars_db -tAc "select current_user, session_user, current_setting('is_superuser')"`],
  ["create_priv", `docker exec -e PGPASSWORD=${shSingleQuote(must("DB_PASSWORD"))} postgres psql -U aroracars_app -d aroracars_db -tAc "select has_schema_privilege('public','CREATE'), has_database_privilege(current_database(),'CREATE')"`],
  ["port", "docker port postgres 2>&1; ss -lntp | grep 5432 || true"],
];

const out = {};
for (const [k, c] of cmds) {
  const r = await exec(conn, c);
  out[k] = { code: r.code, stdout: redact(r.stdout).trim(), stderr: redact(r.stderr).trim() };
}
console.log(JSON.stringify(out, null, 2));
conn.end();
