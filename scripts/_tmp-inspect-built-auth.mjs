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

const host = "72.61.148.175";
const sshPass = "Dhruv@123456#8970";
const conn = new Client();
await new Promise((r, j) => {
  conn
    .on("ready", r)
    .on("error", j)
    .on("keyboard-interactive", (_n, _i, _l, prompts, finish) => finish(prompts.map(() => sshPass)))
    .connect({ host, username: "root", password: sshPass, tryKeyboard: true, readyTimeout: 45000 });
});

const script = `
const fs=require('fs');
const path=require('path');
function walk(dir, acc=[]) {
  for (const ent of fs.readdirSync(dir,{withFileTypes:true})) {
    const p=path.join(dir,ent.name);
    if (ent.isDirectory()) walk(p,acc);
    else if (/\\.(js|json)$/.test(ent.name)) acc.push(p);
  }
  return acc;
}
const roots=['.next/server'];
const needles=['ADMIN_PASSWORD','aroracars2026','aroracars@','checkCredentials','DEV_PASSWORD','developer'];
const hits=[];
for (const root of roots) {
  if (!fs.existsSync(root)) continue;
  for (const f of walk(root)) {
    let t; try{t=fs.readFileSync(f,'utf8')}catch{continue}
    for (const n of needles) {
      if (t.includes(n)) {
        const idx=t.indexOf(n);
        hits.push({file:f, needle:n, ctx:t.slice(Math.max(0,idx-40), idx+n.length+80).replace(/\\n/g,' ')});
      }
    }
  }
}
console.log(JSON.stringify({hitCount:hits.length, hits:hits.slice(0,40)},null,2));
`;

await exec(conn, "cat > /tmp/inspect_auth.js << 'EOF'\n" + script + "\nEOF");
const r = await exec(conn, "docker cp /tmp/inspect_auth.js aroracars:/tmp/inspect_auth.js && docker exec -w /app aroracars node /tmp/inspect_auth.js");
console.log(r.stdout.slice(0, 8000));
if (r.stderr) console.log("ERR", r.stderr.slice(0, 500));
conn.end();
