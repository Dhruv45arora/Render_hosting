import { Client } from "ssh2";
function must(n) {
  const v = process.env[n];
  if (!v) throw new Error(`Missing ${n}`);
  return v;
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
const conn = new Client();
await new Promise((r, j) =>
  conn
    .on("ready", r)
    .on("error", j)
    .connect({ host: must("VPS_HOST"), username: "root", password: must("VPS_PASSWORD"), readyTimeout: 30000 })
);
const pw = must("DB_PASSWORD");
const r = await exec(
  conn,
  `docker exec -e PGPASSWORD=${q(pw)} postgres psql -U platform_admin -d postgres -tAc "select current_user || '|' || current_setting('is_superuser')" 2>&1`
);
console.log(
  JSON.stringify(
    {
      code: r.code,
      stdout: (r.stdout || "").replaceAll(pw, "***").trim(),
      stderr: (r.stderr || "").replaceAll(pw, "***").trim(),
    },
    null,
    2
  )
);
conn.end();
