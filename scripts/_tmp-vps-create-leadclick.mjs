/**
 * Create LeadClick table on VPS aroracars_db (idempotent). Secrets from .env only.
 */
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

const sql = `
CREATE TABLE IF NOT EXISTS "LeadClick" (
  "id" SERIAL PRIMARY KEY,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "kind" TEXT NOT NULL,
  "path" TEXT NOT NULL DEFAULT '/',
  "ip" TEXT NOT NULL DEFAULT '',
  "visitor" TEXT NOT NULL DEFAULT '',
  "session" TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS "LeadClick_createdAt_idx" ON "LeadClick"("createdAt");
CREATE INDEX IF NOT EXISTS "LeadClick_kind_idx" ON "LeadClick"("kind");
CREATE INDEX IF NOT EXISTS "LeadClick_path_idx" ON "LeadClick"("path");
CREATE INDEX IF NOT EXISTS "LeadClick_visitor_idx" ON "LeadClick"("visitor");
ALTER TABLE "LeadClick" OWNER TO aroracars_app;
GRANT ALL ON TABLE "LeadClick" TO aroracars_app;
GRANT USAGE, SELECT ON SEQUENCE "LeadClick_id_seq" TO aroracars_app;
ALTER SEQUENCE "LeadClick_id_seq" OWNER TO aroracars_app;
SELECT 'LeadClick_ok=' || count(*)::text FROM "LeadClick";
`;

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

await exec(conn, `cat > /tmp/leadclick.sql <<'EOF'\n${sql}\nEOF`);
const r = await exec(
  conn,
  `docker cp /tmp/leadclick.sql postgres:/tmp/leadclick.sql && docker exec -e PGPASSWORD=${q(env.DB_PASSWORD)} postgres psql -U platform_admin -d aroracars_db -v ON_ERROR_STOP=1 -f /tmp/leadclick.sql`
);
console.log(
  JSON.stringify(
    {
      code: r.code,
      out: (r.stdout || "").slice(-1500).replaceAll(env.DB_PASSWORD, "***"),
      err: (r.stderr || "").slice(-800).replaceAll(env.DB_PASSWORD, "***"),
    },
    null,
    2
  )
);
conn.end();
process.exit(r.code === 0 ? 0 : 1);
