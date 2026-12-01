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

// Likely Next-expanded password ( $2026 -> empty )
const candidates = ["aroracars@#", "aroracars@#$2026", "aroracars@$$2026", "aroracars2026"];

const results = [];
for (const password of candidates) {
  await exec(
    conn,
    `python3 -c 'import json; open("/tmp/lp.json","w").write(json.dumps({"user":"admin","password":${JSON.stringify(password)}}))'`
  );
  const r = await exec(
    conn,
    `curl -sS -o /tmp/lo.txt -w '%{http_code}' -X POST http://127.0.0.1:3000/api/admin/login -H 'Content-Type: application/json' --data-binary @/tmp/lp.json`
  );
  const body = (await exec(conn, "cat /tmp/lo.txt")).stdout.trim();
  results.push({ passwordLen: password.length, passwordHint: password.replace(/./g, (ch, i) => (i < 8 ? ch : "*")), status: r.stdout.trim(), body });
}

console.log(JSON.stringify(results, null, 2));
conn.end();
