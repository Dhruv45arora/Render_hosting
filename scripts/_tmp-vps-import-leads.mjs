/** Import analytics_v1.leadEvents JSON → LeadClick on VPS. */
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
function sqlStr(s) {
  return `'${String(s ?? "").replace(/'/g, "''")}'`;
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

const get = await exec(
  conn,
  `docker exec -e PGPASSWORD=${q(env.DB_PASSWORD)} postgres psql -U aroracars_app -d aroracars_db -At -c "select value from \\"SiteSetting\\" where key='analytics_v1';"`
);
let events = [];
try {
  const parsed = JSON.parse((get.stdout || "").trim() || "{}");
  events = Array.isArray(parsed.leadEvents) ? parsed.leadEvents : [];
} catch {
  events = [];
}

const inserts = [];
for (const e of events) {
  if (e.kind !== "call" && e.kind !== "wa") continue;
  const at = e.at && !Number.isNaN(Date.parse(e.at)) ? new Date(e.at).toISOString() : null;
  if (!at) continue;
  inserts.push(
    `INSERT INTO "LeadClick" ("createdAt","kind","path","ip","visitor","session") SELECT ${sqlStr(at)}::timestamp, ${sqlStr(e.kind)}, ${sqlStr((e.path || "/").slice(0, 180))}, ${sqlStr((e.ip || "").slice(0, 64))}, ${sqlStr((e.visitor || "").slice(0, 32))}, ${sqlStr((e.session || "").slice(0, 64))} WHERE NOT EXISTS (SELECT 1 FROM "LeadClick" WHERE kind=${sqlStr(e.kind)} AND path=${sqlStr((e.path || "/").slice(0, 180))} AND ip=${sqlStr((e.ip || "").slice(0, 64))} AND "createdAt"=${sqlStr(at)}::timestamp);`
  );
}

const sql = `${inserts.join("\n")}\nSELECT count(*)::text FROM "LeadClick";\n`;
await exec(conn, `cat > /tmp/import_leads.sql <<'EOF'\n${sql}\nEOF`);
const r = await exec(
  conn,
  `docker cp /tmp/import_leads.sql postgres:/tmp/import_leads.sql && docker exec -e PGPASSWORD=${q(env.DB_PASSWORD)} postgres psql -U aroracars_app -d aroracars_db -v ON_ERROR_STOP=1 -f /tmp/import_leads.sql`
);
console.log(
  JSON.stringify(
    {
      legacyEvents: events.length,
      code: r.code,
      out: (r.stdout || "").trim().slice(-500),
      err: (r.stderr || "").trim().slice(-500),
    },
    null,
    2
  )
);
conn.end();
process.exit(r.code === 0 ? 0 : 1);
