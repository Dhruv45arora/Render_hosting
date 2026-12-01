/**
 * Set ADMIN_PASSWORD without $ or # so Next/dotenv/compose cannot mangle it.
 * Updates VPS .env + local .env, recreates container, verifies login.
 */
import { Client } from "ssh2";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const NEW_PASS = "aroracarsAdmin2026"; // no $ or # 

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

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let localText = fs.readFileSync(path.join(root, ".env"), "utf8");
if (/^ADMIN_PASSWORD=/m.test(localText)) {
  localText = localText.replace(/^ADMIN_PASSWORD=.*$/m, `ADMIN_PASSWORD="${NEW_PASS}"`);
} else {
  localText += `\nADMIN_PASSWORD="${NEW_PASS}"\n`;
}
if (!/^VPS_HOST=/m.test(localText)) localText += `\nVPS_HOST="72.61.148.175"\n`;
fs.writeFileSync(path.join(root, ".env"), localText);

const conn = new Client();
const sshPass = "Dhruv@123456#8970";
await new Promise((r, j) => {
  conn
    .on("ready", r)
    .on("error", j)
    .on("keyboard-interactive", (_n, _i, _l, prompts, finish) => finish(prompts.map(() => sshPass)))
    .connect({ host: "72.61.148.175", username: "root", password: sshPass, tryKeyboard: true, readyTimeout: 45000 });
});

const fix = await exec(
  conn,
  `python3 - <<'PY'
from pathlib import Path
import re
p=Path('/root/Render_hosting/.env')
text=p.read_text()
new='${NEW_PASS}'
if re.search(r'^ADMIN_PASSWORD=', text, re.M):
  text=re.sub(r'^ADMIN_PASSWORD=.*$', f'ADMIN_PASSWORD="{new}"', text, flags=re.M)
else:
  text += f'\\nADMIN_PASSWORD="{new}"\\n'
p.write_text(text)
print('ok', [l for l in text.splitlines() if l.startswith('ADMIN_PASSWORD=')][0].split('=',1)[0]+'=***')
PY`
);

await exec(conn, "cd /root/Render_hosting && docker compose up -d --force-recreate aroracars 2>&1 | tail -15");
// apt-get on start can take a while
await exec(conn, "sleep 25");

const verify = await exec(
  conn,
  `python3 -c 'import json; open("/tmp/lp.json","w").write(json.dumps({"user":"admin","password":"${NEW_PASS}"}))' && curl -sS -o /tmp/lo.txt -w '%{http_code}' -X POST http://127.0.0.1:3000/api/admin/login -H 'Content-Type: application/json' --data-binary @/tmp/lp.json && echo && cat /tmp/lo.txt`
);

const old = await exec(
  conn,
  `python3 -c 'import json; open("/tmp/lp2.json","w").write(json.dumps({"user":"admin","password":"aroracars@#"}))' && curl -sS -o /tmp/lo2.txt -w '%{http_code}' -X POST http://127.0.0.1:3000/api/admin/login -H 'Content-Type: application/json' --data-binary @/tmp/lp2.json && echo && cat /tmp/lo2.txt`
);

console.log(
  JSON.stringify(
    {
      fix: fix.stdout.trim(),
      login_new: verify.stdout.trim(),
      login_old_truncated: old.stdout.trim(),
      username: "admin",
      // print new password once so user can log in — this is the fix they need
      newPassword: NEW_PASS,
    },
    null,
    2
  )
);
conn.end();
