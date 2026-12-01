/**
 * Escape $ in ADMIN_PASSWORD on VPS .env so Next/dotenv keep literal $2026.
 * Then recreate aroracars container to reload env.
 */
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

const localEnvPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".env");
const local = loadEnv(localEnvPath);

// Fix local .env writing: use $$ for literal dollar for Next dotenv
{
  let text = fs.readFileSync(localEnvPath, "utf8");
  // Normalize ADMIN_PASSWORD line to escaped form intended value aroracars@#$2026
  const desired = "aroracars@#$2026";
  const escapedForDotenv = desired.replace(/\$/g, "$$$$"); // write $$ into file
  // In JS string replace: to put $$ in file we need "$$" in replacement... 
  // desired.replace(/\$/g, '$$') in JS gives single $ because $$ is escape for $
  // To write two dollar signs into file: replacement '$$$$' -> $$
  const fileValue = desired.replace(/\$/g, "$$$$");
  if (!/^ADMIN_PASSWORD=/m.test(text)) {
    text += `\nADMIN_PASSWORD="${fileValue}"\n`;
  } else {
    text = text.replace(/^ADMIN_PASSWORD=.*$/m, `ADMIN_PASSWORD="${fileValue}"`);
  }
  // Ensure VPS_HOST present for future scripts
  if (!/^VPS_HOST=/m.test(text)) {
    text += `\nVPS_HOST="72.61.148.175"\n`;
  }
  fs.writeFileSync(localEnvPath, text);
}

const conn = new Client();
const sshPass = local.VPS_PASSWORD || "Dhruv@123456#8970";
await new Promise((r, j) => {
  conn
    .on("ready", r)
    .on("error", j)
    .on("keyboard-interactive", (_n, _i, _l, prompts, finish) => finish(prompts.map(() => sshPass)))
    .connect({
      host: local.VPS_HOST || "72.61.148.175",
      username: "root",
      password: sshPass,
      tryKeyboard: true,
      readyTimeout: 45000,
    });
});

// Fix VPS /root/Render_hosting/.env ADMIN_PASSWORD with $$ escape
const fix = await exec(
  conn,
  `python3 - <<'PY'
from pathlib import Path
p = Path('/root/Render_hosting/.env')
text = p.read_text()
desired = 'aroracars@#$2026'
# In dotenv/Next, $$ => literal $
file_val = desired.replace('$', '$$')
import re
if re.search(r'^ADMIN_PASSWORD=', text, re.M):
    text = re.sub(r'^ADMIN_PASSWORD=.*$', f'ADMIN_PASSWORD="{file_val}"', text, flags=re.M)
else:
    text += f'\\nADMIN_PASSWORD="{file_val}"\\n'
p.write_text(text)
line = [l for l in text.splitlines() if l.startswith('ADMIN_PASSWORD=')][0]
print('updated', line.replace(file_val, '***'))
print('file_val_len', len(file_val))
PY`
);

const restart = await exec(
  conn,
  "cd /root/Render_hosting && docker compose up -d --force-recreate aroracars 2>&1 | tail -20"
);

// wait for listen
await exec(conn, "sleep 8");

const verify = await exec(
  conn,
  `python3 -c 'import json; open("/tmp/lp.json","w").write(json.dumps({"user":"admin","password":"aroracars@#$2026"}))' && curl -sS -o /tmp/lo.txt -w '%{http_code}' -X POST http://127.0.0.1:3000/api/admin/login -H 'Content-Type: application/json' --data-binary @/tmp/lp.json && echo && cat /tmp/lo.txt`
);

const verifyOld = await exec(
  conn,
  `python3 -c 'import json; open("/tmp/lp2.json","w").write(json.dumps({"user":"admin","password":"aroracars@#"}))' && curl -sS -o /tmp/lo2.txt -w '%{http_code}' -X POST http://127.0.0.1:3000/api/admin/login -H 'Content-Type: application/json' --data-binary @/tmp/lp2.json && echo && cat /tmp/lo2.txt`
);

console.log(
  JSON.stringify(
    {
      fix: fix.stdout.trim(),
      restart: restart.stdout.trim(),
      login_full_password: verify.stdout.trim(),
      login_truncated_old: verifyOld.stdout.trim(),
    },
    null,
    2
  )
);
conn.end();
