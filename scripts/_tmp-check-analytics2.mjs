import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Client } from "ssh2";
import pg from "pg";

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

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = loadEnv(path.join(root, ".env"));

const neon = new pg.Client({
  connectionString: env.SOURCE_DATABASE_URL || env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});
await neon.connect();
const keys = await neon.query(`select key, length(value) as bytes from "SiteSetting" order by 1`);
const an = await neon.query(`select value from "SiteSetting" where key='analytics_v1'`);
let parsed = null;
try {
  parsed = JSON.parse(an.rows[0]?.value || "{}");
} catch {
  parsed = {};
}
const pathDays = Object.entries(parsed.days || {}).filter(([, d]) => d.paths && Object.keys(d.paths).length);
console.log(
  JSON.stringify(
    {
      neon_keys: keys.rows,
      neon_wa: parsed.totalWa,
      neon_calls: parsed.totalCalls,
      neon_leadEvents: parsed.leadEvents?.length || 0,
      neon_days_with_paths: pathDays.length,
      neon_sample_paths: pathDays.slice(-2).map(([day, d]) => ({ day, paths: d.paths })),
    },
    null,
    2
  )
);
await neon.end();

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

const list = await exec(
  conn,
  `docker exec -e PGPASSWORD=${q(env.DB_PASSWORD)} postgres psql -U aroracars_app -d aroracars_db -tAc "select key || '=' || length(value) from \\"SiteSetting\\" order by 1"`
);
const anVps = await exec(
  conn,
  `docker exec -e PGPASSWORD=${q(env.DB_PASSWORD)} postgres psql -U aroracars_app -d aroracars_db -tAc "select coalesce(value,'') from \\"SiteSetting\\" where key='analytics_v1'"`
);
let vpsParsed = {};
try {
  vpsParsed = JSON.parse((anVps.stdout || "").trim() || "{}");
} catch {
  vpsParsed = { rawLen: (anVps.stdout || "").trim().length };
}

// Live hit test against production domain
let hitStatus = null;
let hitBody = null;
try {
  const res = await fetch("https://aroracars.com/api/analytics/hit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ wa: true, path: "/__audit_probe", session: "auditprobe123456" }),
  });
  hitStatus = res.status;
  hitBody = await res.text();
} catch (e) {
  hitStatus = "err";
  hitBody = String(e.message || e);
}

console.log(
  JSON.stringify(
    {
      vps_keys: (list.stdout || "").trim(),
      vps_analytics: {
        totalWa: vpsParsed.totalWa ?? null,
        totalCalls: vpsParsed.totalCalls ?? null,
        leadEvents: Array.isArray(vpsParsed.leadEvents) ? vpsParsed.leadEvents.length : null,
        hasProbe: JSON.stringify(vpsParsed).includes("__audit_probe"),
      },
      live_hit: { status: hitStatus, body: (hitBody || "").slice(0, 200) },
    },
    null,
    2
  )
);
conn.end();
