/** READ-ONLY analytics_v1 on VPS aroracars_db */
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
      stream.on("close", (code) => resolve({ code, stdout, stderr }));
    });
  });
}

const env = loadEnv(path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), ".env"));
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

const sql = `SELECT left(value, 500) FROM "SiteSetting" WHERE key='analytics_v1';`;
// Better: extract counts via SQL/json
const sql2 = `
SELECT
  coalesce((value::json->>'totalViews')::int,0) AS views,
  coalesce((value::json->>'totalCalls')::int,0) AS calls,
  coalesce((value::json->>'totalWa')::int,0) AS wa,
  coalesce(json_array_length(value::json->'leadEvents'),0) AS lead_events
FROM "SiteSetting" WHERE key='analytics_v1';
`;

const r = await exec(
  conn,
  `docker exec -e PGPASSWORD=${q(env.DB_PASSWORD)} postgres psql -U aroracars_app -d aroracars_db -tAc ${q(sql2)}`
);
console.log(JSON.stringify({ code: r.code, stdout: (r.stdout || "").trim(), stderr: (r.stderr || "").trim().slice(0, 500) }, null, 2));
conn.end();
