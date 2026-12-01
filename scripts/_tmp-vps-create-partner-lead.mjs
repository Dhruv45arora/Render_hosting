/**
 * Create VehiclePartnerLead on VPS aroracars_db (idempotent).
 * Uses the live app container DATABASE_URL (docker hostname postgres) — not Supabase/Neon.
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

const sql = `CREATE TABLE IF NOT EXISTS "VehiclePartnerLead" (
  "id" SERIAL PRIMARY KEY,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "status" TEXT NOT NULL DEFAULT 'new',
  "name" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "email" TEXT NOT NULL DEFAULT '',
  "city" TEXT NOT NULL,
  "brand" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "year" TEXT NOT NULL DEFAULT '',
  "registrationNo" TEXT NOT NULL DEFAULT '',
  "category" TEXT NOT NULL DEFAULT '',
  "fuel" TEXT NOT NULL DEFAULT '',
  "transmission" TEXT NOT NULL DEFAULT '',
  "serviceType" TEXT NOT NULL DEFAULT 'both',
  "availabilityNote" TEXT NOT NULL DEFAULT '',
  "insuranceValid" TEXT NOT NULL DEFAULT '',
  "permitNote" TEXT NOT NULL DEFAULT '',
  "message" TEXT NOT NULL DEFAULT '',
  "photoKeys" TEXT NOT NULL DEFAULT '',
  "rcKey" TEXT NOT NULL DEFAULT '',
  "consent" BOOLEAN NOT NULL DEFAULT false,
  "ip" TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS "VehiclePartnerLead_status_idx" ON "VehiclePartnerLead"("status");
CREATE INDEX IF NOT EXISTS "VehiclePartnerLead_createdAt_idx" ON "VehiclePartnerLead"("createdAt");
CREATE INDEX IF NOT EXISTS "VehiclePartnerLead_phone_idx" ON "VehiclePartnerLead"("phone");
SELECT 'VehiclePartnerLead_ok=' || count(*)::text FROM "VehiclePartnerLead";
`;

const remoteSh = `#!/bin/bash
set -euo pipefail
cat > /tmp/partner_lead.sql <<'EOSQL'
${sql}
EOSQL
docker cp /tmp/partner_lead.sql postgres:/tmp/partner_lead.sql
URL=$(docker exec aroracars printenv DATABASE_URL)
HOST=$(URL="$URL" python3 -c 'import os,urllib.parse as u; print(u.urlparse(os.environ["URL"]).hostname or "")')
USER=$(URL="$URL" python3 -c 'import os,urllib.parse as u; print(u.urlparse(os.environ["URL"]).username or "aroracars_app")')
PASS=$(URL="$URL" python3 -c 'import os,urllib.parse as u; print(u.unquote(u.urlparse(os.environ["URL"]).password or ""))')
echo "db_host=$HOST"
echo "db_user=$USER"
docker exec -e PGPASSWORD="$PASS" postgres psql -U "$USER" -d aroracars_db -v ON_ERROR_STOP=1 -f /tmp/partner_lead.sql
docker exec -e PGPASSWORD="$PASS" postgres psql -U "$USER" -d aroracars_db -At -c "select tablename from pg_tables where schemaname='public' and tablename='VehiclePartnerLead';"
`;

const env = loadEnv(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".env"));
const host = env.VPS_HOST || "72.61.148.175";
const sshPass = env.VPS_PASSWORD || "Dhruv@123456#8970";

const conn = new Client();
await new Promise((r, j) => {
  conn
    .on("ready", r)
    .on("error", j)
    .on("keyboard-interactive", (_n, _i, _l, prompts, finish) => finish(prompts.map(() => sshPass)))
    .connect({
      host,
      username: env.VPS_USER || "root",
      password: sshPass,
      tryKeyboard: true,
      readyTimeout: 45000,
    });
});

await exec(conn, `cat > /tmp/create_partner_lead.sh <<'EOF'\n${remoteSh}\nEOF\nchmod +x /tmp/create_partner_lead.sh`);
const r = await exec(conn, "bash /tmp/create_partner_lead.sh");

const redact = (s) => String(s || "").replaceAll(sshPass, "***");
console.log(
  JSON.stringify(
    {
      code: r.code,
      out: redact(r.stdout).trim().slice(-1200),
      err: redact(r.stderr).trim().slice(-600),
    },
    null,
    2
  )
);

conn.end();
process.exit(r.code === 0 && String(r.stdout).includes("VehiclePartnerLead") ? 0 : 1);
