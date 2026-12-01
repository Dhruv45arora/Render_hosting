import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dns from "dns/promises";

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

const env = loadEnv(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".env"));

const ips = await dns.lookup("aroracars.com", { all: true }).catch((e) => ({ error: String(e) }));
console.log("dns", JSON.stringify(ips));

async function tryLogin(label, body) {
  const res = await fetch("https://aroracars.com/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const setCookie = res.headers.getSetCookie?.() || [];
  const rawCookie = res.headers.get("set-cookie");
  const text = await res.text();
  console.log(
    JSON.stringify({
      label,
      status: res.status,
      body: text.slice(0, 200),
      setCookieCount: setCookie.length,
      rawCookiePresent: Boolean(rawCookie),
      rawCookieMeta: rawCookie
        ? {
            hasSecure: /secure/i.test(rawCookie),
            hasHttpOnly: /httponly/i.test(rawCookie),
            hasSameSite: /samesite/i.test(rawCookie),
            path: /path=\//i.test(rawCookie),
          }
        : null,
    })
  );
}

await tryLogin("admin_local_env", {
  user: env.ADMIN_USER || "admin",
  password: env.ADMIN_PASSWORD || "",
});

await tryLogin("developer_local_env", {
  user: env.DEV_USER || "developer",
  password: env.DEV_PASSWORD || "",
});

await tryLogin("ceo_email_guess_devpass", {
  user: "ceo.sammer@aroracars.com",
  password: env.DEV_PASSWORD || "",
});
