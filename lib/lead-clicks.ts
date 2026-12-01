import { prisma } from "./prisma";

export type LeadClickRow = {
  at: string;
  kind: "call" | "wa";
  path: string;
  ip?: string;
  visitor?: string;
  session?: string;
};

export type LeadPathRow = {
  path: string;
  calls: number;
  wa: number;
  total: number;
};

/** Permanent row — Call / WhatsApp only (no cookie). */
export async function recordLeadClick(input: {
  kind: "call" | "wa";
  path: string;
  ip?: string;
  visitor?: string;
  session?: string;
  at?: string;
}) {
  const path = (input.path || "/").trim().slice(0, 180) || "/";
  const createdAt =
    input.at && !Number.isNaN(Date.parse(input.at)) ? new Date(input.at) : new Date();

  return prisma.leadClick.create({
    data: {
      kind: input.kind,
      path,
      ip: (input.ip || "").slice(0, 64),
      visitor: (input.visitor || "").slice(0, 32),
      session: (input.session || "").slice(0, 64),
      createdAt,
    },
  });
}

/** Import legacy JSON leadEvents (one-time / safe to re-run; skips exact dupes by at+kind+path+ip). */
export async function importLegacyLeadEvents(
  events: Array<{
    at?: string;
    kind?: string;
    path?: string;
    ip?: string;
    visitor?: string;
    session?: string;
  }>
) {
  let imported = 0;
  for (const e of events) {
    if (e.kind !== "call" && e.kind !== "wa") continue;
    const path = (e.path || "/").slice(0, 180);
    const at = e.at && !Number.isNaN(Date.parse(e.at)) ? new Date(e.at) : null;
    if (!at) continue;
    const existing = await prisma.leadClick.findFirst({
      where: {
        kind: e.kind,
        path,
        ip: (e.ip || "").slice(0, 64),
        createdAt: at,
      },
      select: { id: true },
    });
    if (existing) continue;
    await prisma.leadClick.create({
      data: {
        kind: e.kind,
        path,
        ip: (e.ip || "").slice(0, 64),
        visitor: (e.visitor || "").slice(0, 32),
        session: (e.session || "").slice(0, 64),
        createdAt: at,
      },
    });
    imported += 1;
  }
  return imported;
}

export async function leadClickTotals() {
  const [calls, wa] = await Promise.all([
    prisma.leadClick.count({ where: { kind: "call" } }),
    prisma.leadClick.count({ where: { kind: "wa" } }),
  ]);
  return { calls, wa, total: calls + wa };
}

/** Newest-first — full history (no artificial 50/200 cap). */
export async function listAllLeadClicks(limit = 5000): Promise<LeadClickRow[]> {
  const rows = await prisma.leadClick.findMany({
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(limit, 1), 20000),
  });
  return rows.map((r) => ({
    at: r.createdAt.toISOString(),
    kind: r.kind === "call" ? "call" : "wa",
    path: r.path,
    ip: r.ip || undefined,
    visitor: r.visitor || undefined,
    session: r.session || undefined,
  }));
}

export async function topLeadPathsFromDb(limit = 50): Promise<LeadPathRow[]> {
  const rows = await prisma.leadClick.groupBy({
    by: ["path", "kind"],
    _count: { _all: true },
  });
  const agg: Record<string, { calls: number; wa: number }> = {};
  for (const r of rows) {
    const cur = agg[r.path] || { calls: 0, wa: 0 };
    if (r.kind === "call") cur.calls += r._count._all;
    else cur.wa += r._count._all;
    agg[r.path] = cur;
  }
  return Object.entries(agg)
    .map(([path, s]) => ({ path, calls: s.calls, wa: s.wa, total: s.calls + s.wa }))
    .sort((a, b) => b.total - a.total || b.wa - a.wa)
    .slice(0, limit);
}
