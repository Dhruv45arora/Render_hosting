/**
 * READ-ONLY image URL audit against Neon (SOURCE_DATABASE_URL / DATABASE_URL).
 * Never prints connection strings or secrets.
 */
import fs from "fs";
import path from "path";
import pg from "pg";
import { fileURLToPath } from "url";

process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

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

function classify(url) {
  if (!url || !String(url).trim()) return "empty";
  const u = String(url).trim();
  if (u.startsWith("data:image")) return "data_uri_inline";
  if (u.startsWith("blob:")) return "blob_ephemeral";
  if (u.startsWith("/uploads/")) return "local_uploads_path";
  if (u.startsWith("/images/")) return "git_public_images";
  if (u.startsWith("/") && !u.startsWith("//")) return "other_local_path";
  if (/^https?:\/\//i.test(u)) {
    try {
      const host = new URL(u).hostname.toLowerCase();
      if (host.includes("cloudinary")) return "external_cloudinary";
      if (host.includes("amazonaws") || host.includes("s3.")) return "external_s3";
      if (host.includes("bunny")) return "external_bunny";
      if (host.includes("imagekit")) return "external_imagekit";
      if (host.includes("unsplash")) return "external_unsplash";
      if (host.includes("aroracars.com")) return "external_aroracars_domain";
      return `external_other:${host}`;
    } catch {
      return "external_malformed";
    }
  }
  return "unknown";
}

function bump(map, key) {
  map[key] = (map[key] || 0) + 1;
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = loadEnv(path.join(root, ".env"));
const url = env.SOURCE_DATABASE_URL || env.DATABASE_URL;
if (!url) {
  console.log(JSON.stringify({ error: "no_database_url" }));
  process.exit(1);
}

const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await c.connect();

const vehicles = (await c.query(`select id, slug, image from "Vehicle"`)).rows;
const blogs = (await c.query(`select id, slug, "featuredImage", content from "BlogPost"`)).rows;
const services = (await c.query(`select id, slug, image from "Service"`)).rows;
const seo = (await c.query(`select id, slug, "featuredImage" from "SeoPage"`)).rows;
const media = (await c.query(`select id, url, "mediaType", "vehicleId", "ownerType" from "MediaAsset"`)).rows;

const vehicleClasses = {};
const vehicleSamples = { local_uploads_path: [], data_uri_inline: [], external: [], git_public_images: [] };
let vehiclesWithImage = 0;
for (const v of vehicles) {
  const cls = classify(v.image);
  bump(vehicleClasses, cls);
  if (v.image && String(v.image).trim()) vehiclesWithImage += 1;
  if (cls === "local_uploads_path" && vehicleSamples.local_uploads_path.length < 5) {
    vehicleSamples.local_uploads_path.push({ slug: v.slug, path: v.image.slice(0, 80) });
  }
  if (cls === "data_uri_inline" && vehicleSamples.data_uri_inline.length < 3) {
    vehicleSamples.data_uri_inline.push({ slug: v.slug, len: v.image.length });
  }
  if (cls.startsWith("external") && vehicleSamples.external.length < 5) {
    vehicleSamples.external.push({ slug: v.slug, image: v.image.slice(0, 120) });
  }
  if (cls === "git_public_images" && vehicleSamples.git_public_images.length < 3) {
    vehicleSamples.git_public_images.push({ slug: v.slug, image: v.image });
  }
}

const blogFeatured = {};
let blogsWithFeatured = 0;
let blogsWithContentImg = 0;
const contentImgClasses = {};
for (const b of blogs) {
  const cls = classify(b.featuredImage);
  bump(blogFeatured, cls);
  if (b.featuredImage && String(b.featuredImage).trim()) blogsWithFeatured += 1;
  const content = b.content || "";
  const imgs = [...content.matchAll(/src=["']([^"']+)["']/gi)].map((m) => m[1]);
  if (imgs.length) blogsWithContentImg += 1;
  for (const src of imgs) bump(contentImgClasses, classify(src));
}

const serviceClasses = {};
let servicesWithImage = 0;
for (const s of services) {
  const cls = classify(s.image);
  bump(serviceClasses, cls);
  if (s.image && String(s.image).trim()) servicesWithImage += 1;
}

const seoClasses = {};
let seoWithImage = 0;
for (const s of seo) {
  const cls = classify(s.featuredImage);
  bump(seoClasses, cls);
  if (s.featuredImage && String(s.featuredImage).trim()) seoWithImage += 1;
}

const mediaClasses = {};
for (const m of media) bump(mediaClasses, classify(m.url));

const report = {
  read_only: true,
  vehicle_total: vehicles.length,
  vehicles_with_nonempty_image: vehiclesWithImage,
  vehicle_image_classes: vehicleClasses,
  vehicle_samples: vehicleSamples,
  blog_total: blogs.length,
  blogs_with_featuredImage: blogsWithFeatured,
  blog_featured_classes: blogFeatured,
  blogs_with_img_in_content: blogsWithContentImg,
  blog_content_img_classes: contentImgClasses,
  service_total: services.length,
  services_with_image: servicesWithImage,
  service_image_classes: serviceClasses,
  seo_total: seo.length,
  seo_with_featuredImage: seoWithImage,
  seo_featured_classes: seoClasses,
  media_asset_total: media.length,
  media_asset_classes: mediaClasses,
};

console.log(JSON.stringify(report, null, 2));
await c.end();
