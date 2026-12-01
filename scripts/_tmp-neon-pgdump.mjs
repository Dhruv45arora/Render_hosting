/**
 * Dump Neon via docker postgres:18 client into ./backups (gitignored).
 * Never prints passwords/URLs with credentials.
 */
import { spawnSync } from "child_process";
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

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = loadEnv(path.join(root, ".env"));
const url = env.SOURCE_DATABASE_URL || env.DATABASE_URL;
if (!url) throw new Error("Missing SOURCE_DATABASE_URL");

const u = new URL(url);
// Prefer Neon direct endpoint (pg_dump via pooler/pgbouncer is unreliable)
let host = u.hostname.replace("-pooler", "");
const port = u.port || "5432";
const database = (u.pathname.replace(/^\//, "") || "neondb").split("?")[0];
const user = decodeURIComponent(u.username);
const password = decodeURIComponent(u.password);

const backups = path.join(root, "backups");
fs.mkdirSync(backups, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const outFile = path.join(backups, `neon-aroracars-${stamp}.sql`);
const outName = path.basename(outFile);

// Prefer direct/non-pooler host if present in URL; keep as-is.
console.log(`Dumping Neon public schema via docker postgres:18 → backups/${outName}`);
console.log(`Host: ${host} db: ${database} user: ${user}`);

const args = [
  "run",
  "--rm",
  "-e",
  `PGPASSWORD=${password}`,
  "-e",
  "PGSSLMODE=require",
  "postgres:18",
  "pg_dump",
  "-h",
  host,
  "-p",
  port,
  "-U",
  user,
  "-d",
  database,
  "--no-owner",
  "--no-acl",
  "--clean",
  "--if-exists",
  "--schema=public",
  "--format=plain",
];

const res = spawnSync("docker", args, {
  encoding: "utf8",
  maxBuffer: 1024 * 1024 * 200,
  env: { ...process.env, NODE_TLS_REJECT_UNAUTHORIZED: "0" },
});

if (res.status !== 0) {
  console.error("pg_dump failed");
  console.error((res.stderr || "").replaceAll(password, "***").slice(0, 2000));
  process.exit(res.status || 1);
}

let sql = res.stdout || "";
// Neon/SSL noise sometimes not in stdout
if (!sql.includes("CREATE TABLE") && !sql.includes("CREATE TABLE IF NOT EXISTS")) {
  console.error("Dump looks empty / missing CREATE TABLE");
  console.error((res.stderr || "").replaceAll(password, "***").slice(0, 1500));
  process.exit(1);
}

fs.writeFileSync(outFile, sql, "utf8");
console.log(`OK bytes=${Buffer.byteLength(sql)} tables≈${(sql.match(/CREATE TABLE/g) || []).length}`);
console.log(`FILE=${outFile}`);
