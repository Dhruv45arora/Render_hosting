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

// Neon (source / maybe still production)
const neon = new pg.Client({
  connectionString: env.SOURCE_DATABASE_URL || env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});
await neon.connect();
const neonRow = await neon.query(`select value from "SiteSetting" where key='analytics_v1'`);
const neonVal = neonRow.rows[0]?.value || "";
let neonParsed = null;
try {
  neonParsed = neonVal ? JSON.parse(neonVal) : null;
} catch {
  neonParsed = null;
}
console.log(
  JSON.stringify(
    {
      neon: {
        has: Boolean(neonVal),
        bytes: neonVal.length,
        totalCalls: neonParsed?.totalCalls ?? null,
        totalWa: neonParsed?.totalWa ?? null,
        leadEvents: neonParsed?.leadEvents?.length ?? 0,
        dayKeys: neonParsed ? Object.keys(neonParsed.days || {}).length : 0,
      },
    },
    null,
    2
  )
);
await neon.end();

// VPS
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

const sql = `SELECT coalesce(length(value),0)::text || '|' || coalesce(left(value,120),'') FROM "SiteSetting" WHERE key='analytics_v1';`;
await exec(conn, `cat > /tmp/an.sql <<'EOF'\n${sql}\nEOF`);
const r = await exec(
  conn,
  `docker cp /tmp/an.sql postgres:/tmp/an.sql && docker exec -e PGPASSWORD=${q(env.DB_PASSWORD)} postgres psql -U aroracars_app -d aroracars_db -tAc -f /tmp/an.sql`
);
const raw = (r.stdout || "").trim();
const [bytes, head] = raw.split("|");
let vpsParsed = null;
if (Number(bytes) > 0) {
  const full = await exec(
    conn,
    `docker exec -e PGPASSWORD=${q(env.DB_PASSWORD)} postgres psql -U aroracars_app -d aroracars_db -tAc "select value from \\"SiteSetting\\" where key='analytics_v1'"`
  );
  try {
    vpsParsed = JSON.parse((full.stdout || "").trim());
  } catch {
    vpsParsed = { parseError: true, head: (full.stdout || "").slice(0, 100) };
  }
}

// Is app container using this DB?
const appEnv = await exec(
  conn,
  `docker ps --format '{{.Names}}' ; ls /root/Render_hosting 2>/dev/null | head -20; grep -E '^DATABASE_URL|COMPOSE|postgres' /root/Render_hosting/.env 2>/dev/null | sed -E 's/(PASSWORD=|:\\/\\/[^:]+:)[^@\\/]+/\\1***/' | head -20`
);

console.log(
  JSON.stringify(
    {
      vps: {
        code: r.code,
        bytes: bytes || "0",
        head: (head || "").slice(0, 120),
        totalCalls: vpsParsed?.totalCalls ?? null,
        totalWa: vpsParsed?.totalWa ?? null,
        leadEvents: Array.isArray(vpsParsed?.leadEvents) ? vpsParsed.leadEvents.length : null,
        recentSample: Array.isArray(vpsParsed?.leadEvents) ? vpsParsed.leadEvents.slice(0, 3) : null,
      },
      app_probe: {
        code: appEnv.code,
        out: (appEnv.stdout || "").slice(0, 2000),
      },
    },
    null,
    2
  )
);
conn.end();
