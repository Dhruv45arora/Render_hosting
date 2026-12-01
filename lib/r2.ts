import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

function accountId() {
  return process.env.R2_ACCOUNT_ID || process.env.CLOUDFLARE_ACCOUNT_ID || "";
}

function jurisdiction() {
  return (process.env.R2_JURISDICTION || "eu").toLowerCase().replace(/[^a-z]/g, "") || "eu";
}

export function r2Configured() {
  return Boolean(accountId() && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY);
}

export function getR2Client() {
  const id = accountId();
  if (!id || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY) {
    throw new Error("R2 credentials missing");
  }
  const j = jurisdiction();
  const endpoint =
    process.env.R2_ENDPOINT ||
    (j && j !== "auto"
      ? `https://${id}.${j}.r2.cloudflarestorage.com`
      : `https://${id}.r2.cloudflarestorage.com`);
  return new S3Client({
    region: "auto",
    endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    },
  });
}

export function r2Bucket() {
  return process.env.R2_BUCKET || "aroracar-images";
}

/** Private partner docs — not served via public CDN URL. */
export async function putPrivateR2Object(opts: {
  key: string;
  body: Buffer;
  contentType: string;
}) {
  const client = getR2Client();
  await client.send(
    new PutObjectCommand({
      Bucket: r2Bucket(),
      Key: opts.key,
      Body: opts.body,
      ContentType: opts.contentType,
      CacheControl: "private, max-age=0, no-store",
    })
  );
  return opts.key;
}
