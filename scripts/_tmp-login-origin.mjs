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
const user = env.ADMIN_USER || "admin";
const pass = env.ADMIN_PASSWORD || "";

const conn = new Client();
await new Promise((r, j) => {
  conn
    .on("ready", r)
    .on("error", j)
    .on("keyboard-interactive", (_n, _i, _l, prompts, finish) => finish(prompts.map(() => sshPass)))
    .connect({ host, username: "root", password: sshPass, tryKeyboard: true, readyTimeout: 45000 });
});

// Write password to a temp file on server so shell doesn't mangle # $
await exec(
  conn,
  `python3 - <<'PY'
import json
open('/tmp/login_body.json','w').write(json.dumps({"user": ${JSON.stringify(user)}, "password": ${JSON.stringify(pass)}}))
print('wrote', len(open('/tmp/login_body.json').read()))
PY`
);

const localHit = await exec(
  conn,
  `curl -sS -D /tmp/login_headers.txt -o /tmp/login_body_out.txt -X POST http://127.0.0.1:3000/api/admin/login -H 'Content-Type: application/json' --data-binary @/tmp/login_body.json; echo; echo '---headers---'; cat /tmp/login_headers.txt; echo '---body---'; cat /tmp/login_body_out.txt`
);

const publicViaIp = await exec(
  conn,
  `curl -sS -o /tmp/login_cf.txt -w '%{http_code}' -X POST https://aroracars.com/api/admin/login -H 'Content-Type: application/json' --data-binary @/tmp/login_body.json; echo; cat /tmp/login_cf.txt`
);

const nginx = await exec(
  conn,
  `ls /etc/nginx/sites-enabled 2>/dev/null; grep -R 'aroracars\\|proxy_pass\\|server_name' /etc/nginx/sites-enabled /etc/nginx/conf.d 2>/dev/null | head -40`
);

console.log(
  JSON.stringify(
    {
      vps_localhost_3000: (localHit.stdout || "").slice(0, 2000),
      via_public_domain_from_vps: (publicViaIp.stdout || "").slice(0, 500),
      nginx: (nginx.stdout || "").slice(0, 1500),
    },
    null,
    2
  )
);
conn.end();
