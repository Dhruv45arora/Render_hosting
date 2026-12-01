import { createRequire } from "module";
import { register } from "node:module";
import { pathToFileURL } from "node:url";

// Prefer compiling via next's path aliases is heavy — count from source text instead.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "service-galleries.ts");
const text = fs.readFileSync(file, "utf8");
const slugs = [
  "bike-rental-dehradun",
  "car-rental-dehradun",
  "taxi",
  "taxi-service-in-dehradun",
  "tempo-traveller-rental-dehradun",
];

for (const slug of slugs) {
  const re = new RegExp(`"${slug}": \\[([\\s\\S]*?)\\n  \\],`);
  const m = text.match(re);
  if (!m) {
    console.log(slug, "NOT FOUND");
    continue;
  }
  const srcs = [...m[1].matchAll(/src:\s*`[^`]+`/g)].map((x) => x[0]);
  const unique = new Set(srcs);
  console.log(`${slug}: ${srcs.length} entries, ${unique.size} unique srcs`);
}
