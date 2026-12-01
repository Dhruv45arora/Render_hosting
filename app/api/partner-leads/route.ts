import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { putPrivateR2Object, r2Configured } from "@/lib/r2";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_FILE = 5 * 1024 * 1024;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const recentByIp = new Map<string, number[]>();

const IMAGE_OK = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", ""]);
const DOC_OK = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "application/pdf", ""]);

function clientIp(req: Request) {
  const xf = req.headers.get("x-forwarded-for") || "";
  return xf.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}

function rateLimit(ip: string) {
  const now = Date.now();
  const prev = (recentByIp.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (prev.length >= 5) return false;
  prev.push(now);
  recentByIp.set(ip, prev);
  return true;
}

function sniffMime(buf: Buffer, fallback: string) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return "image/png";
  }
  if (
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  if (buf.length >= 4 && buf.toString("ascii", 0, 4) === "%PDF") return "application/pdf";
  return fallback || "";
}

function extFor(mime: string) {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  if (mime === "application/pdf") return "pdf";
  return "jpg";
}

async function storeFile(file: File, prefix: string, allowPdf: boolean) {
  if (file.size > MAX_FILE) throw new Error("Each file must be under 5 MB");
  const buf = Buffer.from(await file.arrayBuffer());
  const mime = sniffMime(buf, file.type === "image/jpg" ? "image/jpeg" : file.type);
  const allow = allowPdf ? DOC_OK : IMAGE_OK;
  if (!mime || !allow.has(mime)) {
    throw new Error(allowPdf ? "Use JPG, PNG, WebP or PDF" : "Use JPG, PNG or WebP for photos");
  }
  const key = `${prefix}/${Date.now().toString(36)}-${randomBytes(4).toString("hex")}.${extFor(mime)}`;
  if (r2Configured()) {
    await putPrivateR2Object({ key, body: buf, contentType: mime });
    return key;
  }
  // Dev / missing R2: keep a short marker (no public disk path for RC/docs)
  return `local-pending/${key}`;
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!rateLimit(ip)) {
    return NextResponse.json({ error: "Too many submissions. Try again later." }, { status: 429 });
  }

  const form = await req.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ error: "Expected multipart form data" }, { status: 400 });
  }

  const name = String(form.get("name") || "").trim();
  const phone = String(form.get("phone") || "").trim();
  const email = String(form.get("email") || "").trim();
  const city = String(form.get("city") || "").trim();
  const brand = String(form.get("brand") || "").trim();
  const model = String(form.get("model") || "").trim();
  const year = String(form.get("year") || "").trim();
  const registrationNo = String(form.get("registrationNo") || "").trim();
  const category = String(form.get("category") || "").trim();
  const fuel = String(form.get("fuel") || "").trim();
  const transmission = String(form.get("transmission") || "").trim();
  const serviceType = String(form.get("serviceType") || "both").trim();
  const availabilityNote = String(form.get("availabilityNote") || "").trim();
  const insuranceValid = String(form.get("insuranceValid") || "").trim();
  const permitNote = String(form.get("permitNote") || "").trim();
  const message = String(form.get("message") || "").trim();
  const consent = String(form.get("consent") || "") === "on" || String(form.get("consent") || "") === "true";

  if (!name || !phone || !city || !brand || !model) {
    return NextResponse.json(
      { error: "Name, phone, city, brand and model are required" },
      { status: 400 }
    );
  }
  if (!consent) {
    return NextResponse.json({ error: "Consent is required to contact you about this partnership" }, { status: 400 });
  }
  if (phone.replace(/\D/g, "").length < 10) {
    return NextResponse.json({ error: "Enter a valid mobile number" }, { status: 400 });
  }

  // Light spam / duplicate guard (same phone + registration within 24h)
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const dup = await prisma.vehiclePartnerLead.findFirst({
    where: {
      phone,
      createdAt: { gte: dayAgo },
      ...(registrationNo ? { registrationNo } : {}),
    },
    select: { id: true },
  });
  if (dup) {
    return NextResponse.json(
      { error: "We already received an application from this number recently. Our team will call you." },
      { status: 409 }
    );
  }

  const photoKeys: string[] = [];
  try {
    const photos = form.getAll("photos").filter((f) => f && typeof f !== "string") as File[];
    for (const f of photos.slice(0, 6)) {
      if (!f.size) continue;
      photoKeys.push(await storeFile(f, "partner-uploads/photos", false));
    }
    let rcKey = "";
    const rc = form.get("rc");
    if (rc && typeof rc !== "string" && (rc as File).size > 0) {
      rcKey = await storeFile(rc as File, "partner-uploads/rc", true);
    }

    const row = await prisma.vehiclePartnerLead.create({
      data: {
        name,
        phone,
        email,
        city,
        brand,
        model,
        year,
        registrationNo,
        category,
        fuel,
        transmission,
        serviceType: ["self_drive", "chauffeur", "both"].includes(serviceType) ? serviceType : "both",
        availabilityNote,
        insuranceValid,
        permitNote,
        message,
        photoKeys: photoKeys.join(","),
        rcKey,
        consent,
        ip,
        status: "new",
      },
    });

    return NextResponse.json({ ok: true, id: row.id });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not save application";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
