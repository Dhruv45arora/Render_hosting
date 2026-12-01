import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const STATUSES = new Set(["new", "under_review", "contacted", "approved", "rejected"]);

export async function PUT(req: Request) {
  const body = await req.json().catch(() => null);
  const id = Number(body?.id);
  const status = String(body?.status || "");
  if (!id || !STATUSES.has(status)) {
    return NextResponse.json({ error: "id and valid status required" }, { status: 400 });
  }
  await prisma.vehiclePartnerLead.update({
    where: { id },
    data: { status },
  });
  return NextResponse.json({ ok: true });
}
