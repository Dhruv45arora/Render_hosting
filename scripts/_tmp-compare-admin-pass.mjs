import { createHash } from "crypto";
import { Client } from "ssh2";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

function loadEnv(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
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

function fp(s) {
  return {
    len: (s || "").length,
    sha12: createHash("sha256")
      .update(s || "")
      .digest("hex")
      .slice(0, 12),
    hasHash: (s || "").includes("#"),
    hasDollar: (s || "").includes("$"),
  };
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = loadEnv(path.join(root, ".env"));
const host = env.VPS_HOST || "72.61.148.175";
const sshPass = env.VPS_PASSWORD || "Dhruv@123456#8970";

const remoteJs = [
  "const c=require('crypto');",
  "const fs=require('fs');",
  "function fp(s){s=s||'';return{len:s.length,sha12:c.createHash('sha256').update(s).digest('hex').slice(0,12),hasHash:s.indexOf('#')>=0,hasDollar:s.indexOf('$')>=0};}",
  "function load(p){",
  "  try{",
  "    const out={};",
  "    for (const line of fs.readFileSync(p,'utf8').split(/\\n/)){",
  "      if(!line||line.charAt(0)==='#') continue;",
  "      const i=line.indexOf('='); if(i<0) continue;",
  "      let v=line.slice(i+1).trim();",
  "      if((v.charAt(0)==='\"'&&v.slice(-1)==='\"')||(v.charAt(0)===\"'\"&&v.slice(-1)===\"'\")) v=v.slice(1,-1);",
  "      out[line.slice(0,i).trim()]=v;",
  "    }",
  "    return out;",
  "  }catch(e){return null;}",
  "}",
  "const file=load('/root/Render_hosting/.env');",
  "const out={",
  "  container:{ADMIN_USER:process.env.ADMIN_USER||null,DEV_USER:process.env.DEV_USER||null,admin:fp(process.env.ADMIN_PASSWORD),dev:fp(process.env.DEV_PASSWORD)},",
  "  file:file?{ADMIN_USER:file.ADMIN_USER||null,DEV_USER:file.DEV_USER||null,admin:fp(file.ADMIN_PASSWORD),dev:fp(file.DEV_PASSWORD)}:null",
  "};",
  "console.log(JSON.stringify(out));",
].join("\n");

const conn = new Client();
await new Promise((r, j) => {
  conn
    .on("ready", r)
    .on("error", j)
    .on("keyboard-interactive", (_n, _i, _l, prompts, finish) => finish(prompts.map(() => sshPass)))
    .connect({ host, username: "root", password: sshPass, tryKeyboard: true, readyTimeout: 45000 });
});

await exec(conn, "cat > /tmp/fp_admin.js << 'EOF'\n" + remoteJs + "\nEOF");
const inContainer = await exec(
  conn,
  "docker cp /tmp/fp_admin.js aroracars:/tmp/fp_admin.js && docker exec -w /tmp aroracars node fp_admin.js"
);
const onHost = await exec(conn, "node /tmp/fp_admin.js");

let parsed = null;
try {
  parsed = JSON.parse((inContainer.stdout || "").trim());
} catch {
  parsed = { error: true, stdout: inContainer.stdout, stderr: inContainer.stderr };
}

const localAdmin = fp(env.ADMIN_PASSWORD);
const localDev = fp(env.DEV_PASSWORD);

console.log(
  JSON.stringify(
    {
      local: { ADMIN_USER: env.ADMIN_USER, DEV_USER: env.DEV_USER, admin: localAdmin, dev: localDev },
      vps_from_container_process_env: parsed,
      vps_host_file_via_node: (onHost.stdout || "").trim().slice(0, 1200),
      match_admin: parsed?.container?.admin?.sha12 === localAdmin.sha12,
      match_file_admin: parsed?.file?.admin?.sha12 === localAdmin.sha12,
      match_dev: parsed?.container?.dev?.sha12 === localDev.sha12,
    },
    null,
    2
  )
);
conn.end();
