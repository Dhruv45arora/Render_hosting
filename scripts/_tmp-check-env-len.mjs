import fs from "fs";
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
const e = loadEnv(".env");
console.log(
  JSON.stringify({
    VPS_HOST: e.VPS_HOST,
    VPS_USER: e.VPS_USER,
    VPS_PASSWORD_len: e.VPS_PASSWORD?.length ?? 0,
    DB_PASSWORD_len: e.DB_PASSWORD?.length ?? 0,
  })
);
