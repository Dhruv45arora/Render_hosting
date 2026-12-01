/**
 * Diagnose admin login env on VPS (no password values printed).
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

const cmds = [
  ["containers", "docker ps --format '{{.Names}}\t{{.Status}}\t{{.Ports}}'"],
  [
    "app_env_keys",
    "docker exec aroracars sh -c 'env | grep -E \"^(ADMIN_USER|ADMIN_PASSWORD|DEV_USER|DEV_PASSWORD|AUTH_SECRET|DATABASE_URL|NODE_ENV)=\" | sed -E \"s/(PASSWORD|SECRET|DATABASE_URL)=.*/\\1=***len:\\${#*(=)}/; s/=.*/=&/\"' 2>&1 || docker exec aroracars printenv 2>&1 | grep -E 'ADMIN_|AUTH_|DEV_|DATABASE' | sed -E 's/(=).*/\\1***/'",
  ],
  [
    "env_lens",
    `docker exec aroracars sh -c 'echo ADMIN_USER_set=$( [ -n "$ADMIN_USER" ] && echo yes || echo no); echo ADMIN_PASSWORD_len=$(printf %s "$ADMIN_PASSWORD" | wc -c); echo DEV_USER_set=$( [ -n "$DEV_USER" ] && echo yes || echo no); echo DEV_PASSWORD_len=$(printf %s "$DEV_PASSWORD" | wc -c); echo AUTH_SECRET_len=$(printf %s "$AUTH_SECRET" | wc -c); echo DATABASE_URL_set=$( [ -n "$DATABASE_URL" ] && echo yes || echo no); echo NODE_ENV=$NODE_ENV'`,
  ],
  ["compose_env", "ls -la /root/Render_hosting/.env /root/Render_hosting/compose.yaml /root/Render_hosting/docker-compose.yml 2>&1 | head -20"],
  [
    "dotenv_keys",
    "grep -E '^(ADMIN_USER|ADMIN_PASSWORD|DEV_USER|DEV_PASSWORD|AUTH_SECRET|DATABASE_URL)=' /root/Render_hosting/.env 2>/dev/null | sed -E 's/(PASSWORD|SECRET)=.*/\\1=***/; s/(DATABASE_URL=).*/\\1***/'",
  ],
];

const report = {};
for (const [k, c] of cmds) {
  const r = await exec(conn, c);
  report[k] = {
    code: r.code,
    out: (r.stdout || "").replaceAll(env.VPS_PASSWORD || "", "***").replaceAll(env.DB_PASSWORD || "", "***").trim().slice(0, 2500),
    err: (r.stderr || "").trim().slice(0, 500),
  };
}

// Probe live login API with intentional wrong password (should 401), and check response shape
let probe = {};
try {
  const res = await fetch("https://aroracars.com/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "admin", password: "__wrong_probe__" }),
  });
  probe = {
    status: res.status,
    setCookie: res.headers.get("set-cookie") ? "present" : "absent",
    body: (await res.text()).slice(0, 200),
  };
} catch (e) {
  probe = { error: String(e.message || e) };
}
report.live_wrong_login = probe;

// Correct credentials from local .env — only report status, never echo password
try {
  const res = await fetch("https://aroracars.com/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: env.ADMIN_USER || "admin",
      password: env.ADMIN_PASSWORD || "",
    }),
  });
  const setCookie = res.headers.get("set-cookie") || "";
  report.live_env_admin_login = {
    status: res.status,
    hasSetCookie: Boolean(setCookie),
    cookieHasSecure: /secure/i.test(setCookie),
    cookieHasHttpOnly: /httponly/i.test(setCookie),
    cookieHasSameSite: /samesite/i.test(setCookie),
    body: (await res.text()).slice(0, 200),
    adminUserUsed: env.ADMIN_USER || "admin",
    adminPassLen: (env.ADMIN_PASSWORD || "").length,
  };
} catch (e) {
  report.live_env_admin_login = { error: String(e.message || e) };
}

console.log(JSON.stringify(report, null, 2));
conn.end();
