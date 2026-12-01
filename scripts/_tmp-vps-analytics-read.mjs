import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Client } from "ssh2";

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

const env = loadEnv(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".env"));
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

const cmd = [
  `docker exec -e PGPASSWORD=${q(env.DB_PASSWORD)} postgres \\`,
  `psql -U aroracars_app -d aroracars_db -At -c "select key, length(value) from \\"SiteSetting\\" order by 1;"`,
].join(" ");

const keys = await exec(conn, cmd);
console.log("KEYS", keys.code, keys.stdout.trim(), keys.stderr.trim());

const get = await exec(
  conn,
  `docker exec -e PGPASSWORD=${q(env.DB_PASSWORD)} postgres psql -U aroracars_app -d aroracars_db -At -c "select value from \\"SiteSetting\\" where key = 'analytics_v1';"`
);

const raw = (get.stdout || "").trim();
let summary = { bytes: raw.length, parseOk: false };
try {
  const p = JSON.parse(raw);
  summary = {
    bytes: raw.length,
    parseOk: true,
    totalViews: p.totalViews,
    totalCalls: p.totalCalls,
    totalWa: p.totalWa,
    leadEvents: Array.isArray(p.leadEvents) ? p.leadEvents.length : 0,
    latest: Array.isArray(p.leadEvents) ? p.leadEvents.slice(0, 5) : [],
    hasProbe: JSON.stringify(p).includes("__audit_probe"),
  };
} catch (e) {
  summary.error = String(e.message || e);
  summary.head = raw.slice(0, 200);
}
console.log(JSON.stringify(summary, null, 2));
conn.end();
