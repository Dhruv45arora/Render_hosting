/**
 * SSH inspect VPS postgres — never prints passwords.
 * Env: VPS_HOST, VPS_USER, VPS_PASSWORD, DB_NAME, DB_USER, DB_PASSWORD
 */
import { Client } from "ssh2";

function must(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name}`);
  return v;
}

function shSingleQuote(s) {
  return `'${String(s).replace(/'/g, `'\"'\"'`)}'`;
}

const host = must("VPS_HOST");
const username = process.env.VPS_USER || "root";
const password = must("VPS_PASSWORD");
const dbName = process.env.DB_NAME || "aroracars_db";
const dbUser = process.env.DB_USER || "aroracars_app";
const dbPassword = must("DB_PASSWORD");

function exec(conn, cmd, timeoutMs = 90000) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, { timeout: timeoutMs }, (err, stream) => {
      if (err) return reject(err);
      let stdout = "";
      let stderr = "";
      stream.on("data", (d) => {
        stdout += d.toString();
      });
      stream.stderr.on("data", (d) => {
        stderr += d.toString();
      });
      stream.on("close", (code) => resolve({ code, stdout, stderr }));
    });
  });
}

function redact(s) {
  return String(s || "")
    .replaceAll(dbPassword, "***")
    .replaceAll(password, "***");
}

const conn = new Client();
await new Promise((resolve, reject) => {
  conn
    .on("ready", resolve)
    .on("error", reject)
    .connect({
      host,
      port: 22,
      username,
      password,
      readyTimeout: 30000,
    });
});

const psqlApp = `docker exec -e PGPASSWORD=${shSingleQuote(dbPassword)} postgres psql -U ${dbUser} -d ${dbName} -v ON_ERROR_STOP=1`;

const cmds = [
  ["uname", "uname -a"],
  ["docker_ps", "docker ps --format '{{.Names}}\t{{.Image}}\t{{.Status}}'"],
  ["docker_nets", "docker network ls --format '{{.Name}}'"],
  [
    "pg_version_super",
    "docker exec postgres psql -U postgres -tAc \"show server_version\" 2>&1",
  ],
  [
    "db_exists",
    `docker exec postgres psql -U postgres -tAc "select 1 from pg_database where datname='${dbName}'" 2>&1`,
  ],
  [
    "role_exists",
    `docker exec postgres psql -U postgres -tAc "select 1 from pg_roles where rolname='${dbUser}'" 2>&1`,
  ],
  [
    "app_connect",
    `${psqlApp} -tAc "select current_user || '|' || current_database() || '|' || current_setting('server_version')" 2>&1`,
  ],
  [
    "app_table_count",
    `${psqlApp} -tAc "select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'" 2>&1`,
  ],
  [
    "app_privileges",
    `docker exec postgres psql -U postgres -d ${dbName} -tAc "select has_database_privilege('${dbUser}', '${dbName}', 'CREATE')" 2>&1`,
  ],
];

const report = {};
for (const [key, cmd] of cmds) {
  const r = await exec(conn, cmd);
  report[key] = {
    code: r.code,
    stdout: redact(r.stdout).trim().slice(0, 3000),
    stderr: redact(r.stderr).trim().slice(0, 800),
  };
}

console.log(JSON.stringify(report, null, 2));
conn.end();
