import { Client } from "ssh2";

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

const conn = new Client();
const sshPass = "Dhruv@123456#8970";
await new Promise((r, j) => {
  conn
    .on("ready", r)
    .on("error", j)
    .on("keyboard-interactive", (_n, _i, _l, prompts, finish) => finish(prompts.map(() => sshPass)))
    .connect({ host: "72.61.148.175", username: "root", password: sshPass, tryKeyboard: true, readyTimeout: 45000 });
});

const cmds = [
  ["ps", "docker exec aroracars sh -c 'ps aux | head -30'"],
  [
    "pid1_env",
    "docker exec aroracars sh -c 'tr \"\\0\" \"\\n\" < /proc/1/environ | grep -E \"ADMIN_|DEV_|AUTH_\" | sed -E \"s/(PASSWORD|SECRET)=.*/\\1=***len:\\${#}\"'",
  ],
  [
    "pid1_lens",
    `docker exec aroracars sh -c 'eval "$(tr \"\\0\" \"\\n\" < /proc/1/environ | sed \"s/^/export /\")" 2>/dev/null; python3 - <<"PY"
import os
for k in ["ADMIN_USER","ADMIN_PASSWORD","DEV_USER","DEV_PASSWORD","AUTH_SECRET"]:
  v=os.environ.get(k,"")
  print(f"{k}_len={len(v)} hash={("#" in v)} dollar={("$" in v)}")
PY'`,
  ],
  [
    "compose",
    "sed -n '1,120p' /root/Render_hosting/compose.yaml",
  ],
  [
    "dotenv_raw_admin_line_meta",
    "python3 - <<'PY'\nimport re,hashlib\ntext=open('/root/Render_hosting/.env','rb').read()\nprint('file_bytes',len(text))\nfor line in text.splitlines():\n  if line.startswith(b'ADMIN_PASSWORD') or line.startswith(b'DEV_') or line.startswith(b'ADMIN_USER'):\n    print(line.split(b'=',1)[0].decode(), 'raw_len_after_eq', len(line.split(b'=',1)[1]) if b'=' in line else None)\nPY",
  ],
];

const out = {};
for (const [k, c] of cmds) {
  const r = await exec(conn, c);
  out[k] = { code: r.code, stdout: (r.stdout || "").slice(0, 2500), stderr: (r.stderr || "").slice(0, 400) };
}
console.log(JSON.stringify(out, null, 2));
conn.end();
