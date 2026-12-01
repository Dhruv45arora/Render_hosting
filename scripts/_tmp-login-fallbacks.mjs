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

const env = loadEnv(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".env"));
const host = env.VPS_HOST || "72.61.148.175";
const sshPass = env.VPS_PASSWORD || "Dhruv@123456#8970";

const conn = new Client();
await new Promise((r, j) => {
  conn
    .on("ready", r)
    .on("error", j)
    .on("keyboard-interactive", (_n, _i, _l, prompts, finish) => finish(prompts.map(() => sshPass)))
    .connect({ host, username: "root", password: sshPass, tryKeyboard: true, readyTimeout: 45000 });
});

const candidates = [
  { label: "env_file_password", user: "admin", password: env.ADMIN_PASSWORD },
  { label: "code_fallback_aroracars2026", user: "admin", password: "aroracars2026" },
  { label: "admin_empty_pass", user: "admin", password: "" },
  { label: "ceo_user_env_admin_pass", user: "ceo.sammer@aroracars.com", password: env.ADMIN_PASSWORD },
];

// Also ask the running Next server what it thinks — by hitting a tiny debug via docker exec importing built auth if possible
const builtProbe = await exec(
  conn,
  `docker exec aroracars sh -c 'node -e "try{const m=require(\\"./lib/auth.ts\\");}catch(e){} console.log(\\"cwd\\",process.cwd()); console.log(\\"ADMIN_PASSWORD_runtime_len\\",(process.env.ADMIN_PASSWORD||\\"\\").length); const fs=require(\\"fs\\"); const files=[\\".next/server/app/api/admin/login/route.js\\",\\".next/server/chunks/\\"]; for (const f of [\\".next/server/app/api/admin/login/route.js\\"]) { if(fs.existsSync(f)){ const t=fs.readFileSync(f,\\"utf8\\"); console.log(\\"login_route_has_fallback\\", t.includes(\\"aroracars2026\\")); console.log(\\"login_route_has_env_ref\\", t.includes(\\"ADMIN_PASSWORD\\")); console.log(\\"login_route_snippet_len\\", t.length);} }"'`
);

const results = [];
for (const c of candidates) {
  const bodyPath = `/tmp/login_${c.label}.json`;
  await exec(
    conn,
    `python3 -c 'import json; open(${JSON.stringify(bodyPath)},"w").write(json.dumps({"user":${JSON.stringify(c.user)},"password":${JSON.stringify(c.password||"")}}))'`
  );
  const r = await exec(
    conn,
    `curl -sS -o /tmp/out_${c.label}.txt -w '%{http_code}' -X POST http://127.0.0.1:3000/api/admin/login -H 'Content-Type: application/json' --data-binary @${bodyPath}`
  );
  const body = await exec(conn, `cat /tmp/out_${c.label}.txt`);
  results.push({
    label: c.label,
    user: c.user,
    passLen: (c.password || "").length,
    status: (r.stdout || "").trim(),
    body: (body.stdout || "").trim().slice(0, 120),
  });
}

console.log(
  JSON.stringify(
    {
      builtProbe: (builtProbe.stdout || "").trim().slice(0, 1500),
      builtErr: (builtProbe.stderr || "").trim().slice(0, 500),
      results,
    },
    null,
    2
  )
);
conn.end();
