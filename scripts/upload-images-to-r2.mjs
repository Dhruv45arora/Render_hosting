/**
 * Upload public/images (and optional icons) to Cloudflare R2.
 * Keeps local origin files untouched — dual-serve until NEXT_PUBLIC_MEDIA_BASE_URL is set.
 *
 * Required env (put in .env, never commit secrets):
 *   R2_ACCOUNT_ID
 *   R2_ACCESS_KEY_ID
 *   R2_SECRET_ACCESS_KEY
 *   R2_BUCKET          (e.g. aroracars-media)
 * Optional:
 *   R2_PUBLIC_BASE_URL (e.g. https://cdn.aroracars.com) — printed after upload for wiring
 *   R2_PREFIX          (default "") — object key prefix, keys stay as images/...
 *
 * Usage: node scripts/upload-images-to-r2.mjs
 */
import { createReadStream, existsSync, readdirSync, statSync, readFileSync } from "fs";
import { join, relative, extname } from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";
import { S3Client, PutObjectCommand, HeadBucketCommand } from "@aws-sdk/client-s3";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

function loadEnvFile(name) {
  const p = join(root, name);
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 1) continue;
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    if (!(k in process.env)) process.env[k] = v;
  }
}

loadEnvFile(".env");
loadEnvFile(".env.local");

const ACCOUNT_ID = process.env.R2_ACCOUNT_ID || process.env.CLOUDFLARE_ACCOUNT_ID;
const ACCESS_KEY = process.env.R2_ACCESS_KEY_ID;
const SECRET_KEY = process.env.R2_SECRET_ACCESS_KEY;
const BUCKET = process.env.R2_BUCKET || "aroracar-images";
const PREFIX = (process.env.R2_PREFIX || "").replace(/^\/+|\/+$/g, "");
const PUBLIC_BASE = (process.env.R2_PUBLIC_BASE_URL || process.env.NEXT_PUBLIC_MEDIA_BASE_URL || "").replace(
  /\/$/,
  ""
);
// EU jurisdiction buckets need https://<ACCOUNT_ID>.eu.r2.cloudflarestorage.com
const JURISDICTION = (process.env.R2_JURISDICTION || "eu").toLowerCase().replace(/[^a-z]/g, "");
const ENDPOINT =
  process.env.R2_ENDPOINT ||
  (JURISDICTION && JURISDICTION !== "auto"
    ? `https://${ACCOUNT_ID}.${JURISDICTION}.r2.cloudflarestorage.com`
    : `https://${ACCOUNT_ID}.r2.cloudflarestorage.com`);

if (!ACCOUNT_ID || !ACCESS_KEY || !SECRET_KEY) {
  console.error(
    "Missing R2 credentials. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY in .env"
  );
  process.exit(1);
}

const CONTENT_TYPES = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".avif": "image/avif",
};

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const client = new S3Client({
  region: "auto",
  endpoint: ENDPOINT,
  forcePathStyle: true,
  credentials: {
    accessKeyId: ACCESS_KEY,
    secretAccessKey: SECRET_KEY,
  },
});

async function ensureBucket() {
  try {
    await client.send(new HeadBucketCommand({ Bucket: BUCKET }));
    console.log(`Bucket reachable: ${BUCKET} @ ${ENDPOINT}`);
  } catch (err) {
    // Do not auto-create jurisdiction buckets here — use the dashboard bucket.
    console.error(`Cannot reach bucket ${BUCKET} via ${ENDPOINT}: ${err?.message || err}`);
    process.exit(1);
  }
}

async function uploadFile(absPath, key) {
  const ext = extname(absPath).toLowerCase();
  const ContentType = CONTENT_TYPES[ext] || "application/octet-stream";
  const Body = createReadStream(absPath);
  const size = statSync(absPath).size;
  await client.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body,
      ContentType,
      CacheControl: "public, max-age=31536000, immutable",
    })
  );
  return size;
}

const roots = [
  { dir: join(root, "public", "images"), strip: join(root, "public") },
];
const iconsDir = join(root, "public", "icons");
if (existsSync(iconsDir)) {
  roots.push({ dir: iconsDir, strip: join(root, "public") });
}
for (const name of ["favicon.ico", "apple-touch-icon.png", "icon.png", "icon-192.png", "icon-512.png"]) {
  const p = join(root, "public", name);
  if (existsSync(p)) {
    roots.push({ dir: p, strip: join(root, "public"), file: true });
  }
}

const files = [];
for (const r of roots) {
  if (r.file) {
    files.push({ abs: r.dir, rel: relative(r.strip, r.dir).replace(/\\/g, "/") });
  } else if (existsSync(r.dir)) {
    for (const abs of walk(r.dir)) {
      files.push({ abs, rel: relative(r.strip, abs).replace(/\\/g, "/") });
    }
  }
}

if (!files.length) {
  console.error("No files found under public/images");
  process.exit(1);
}

console.log(`Uploading ${files.length} files to r2://${BUCKET}/…`);
await ensureBucket();

let ok = 0;
let bytes = 0;
const failed = [];

for (const f of files) {
  const key = PREFIX ? `${PREFIX}/${f.rel}` : f.rel;
  try {
    const size = await uploadFile(f.abs, key);
    ok += 1;
    bytes += size;
    const url = PUBLIC_BASE ? `${PUBLIC_BASE}/${key}` : key;
    console.log(`OK  ${key}  (${(size / 1024).toFixed(1)} KiB)  ${url}`);
  } catch (err) {
    failed.push({ key, err: String(err?.message || err) });
    console.error(`FAIL ${key}: ${err?.message || err}`);
  }
}

console.log("\n--- summary ---");
console.log(`uploaded: ${ok}/${files.length}`);
console.log(`bytes: ${(bytes / (1024 * 1024)).toFixed(2)} MiB`);
if (failed.length) {
  console.log(`failed: ${failed.length}`);
  process.exitCode = 1;
} else {
  console.log("All images are on R2. Local public/images were NOT deleted.");
  if (PUBLIC_BASE) {
    console.log(`Set NEXT_PUBLIC_MEDIA_BASE_URL=${PUBLIC_BASE} on the VPS when ready to serve from CDN.`);
  } else {
    console.log(
      "Next: attach a custom domain to the R2 bucket (e.g. cdn.aroracars.com), then set NEXT_PUBLIC_MEDIA_BASE_URL."
    );
  }
}
