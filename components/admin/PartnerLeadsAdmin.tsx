"use client";

import { useRouter } from "next/navigation";

type Row = {
  id: number;
  createdAt: string;
  status: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  brand: string;
  model: string;
  year: string;
  registrationNo: string;
  category: string;
  fuel: string;
  transmission: string;
  serviceType: string;
  availabilityNote: string;
  insuranceValid: string;
  permitNote: string;
  message: string;
  photoKeys: string;
  rcKey: string;
};

const STATUSES = ["new", "under_review", "contacted", "approved", "rejected"];

export default function PartnerLeadsAdmin({ rows }: { rows: Row[] }) {
  const router = useRouter();

  async function setStatus(id: number, status: string) {
    await fetch("/api/admin/partner-leads", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    router.refresh();
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {rows.length === 0 && <p>No partner applications yet.</p>}
      {rows.map((r) => (
        <article
          key={r.id}
          style={{
            background: "#fff",
            border: "1px solid #e5e7eb",
            borderRadius: 12,
            padding: 16,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <div>
              <strong>
                #{r.id} · {r.name}
              </strong>
              <div style={{ fontSize: 13, color: "#666", marginTop: 4 }}>
                {new Date(r.createdAt).toLocaleString("en-IN")} · {r.city}
              </div>
            </div>
            <select value={r.status} onChange={(e) => setStatus(r.id, e.target.value)}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <p style={{ margin: "10px 0 0" }}>
            {r.phone}
            {r.email ? ` · ${r.email}` : ""}
          </p>
          <p style={{ margin: "6px 0 0" }}>
            <strong>
              {r.brand} {r.model}
            </strong>
            {r.year ? ` (${r.year})` : ""}
            {r.registrationNo ? ` · ${r.registrationNo}` : ""}
            <br />
            {[r.category, r.fuel, r.transmission, r.serviceType].filter(Boolean).join(" · ")}
          </p>
          {(r.availabilityNote || r.insuranceValid || r.permitNote || r.message) && (
            <p style={{ margin: "8px 0 0", color: "#444", fontSize: 14, whiteSpace: "pre-wrap" }}>
              {[r.availabilityNote, r.insuranceValid, r.permitNote, r.message].filter(Boolean).join("\n")}
            </p>
          )}
          <p style={{ margin: "8px 0 0", fontSize: 12, color: "#888" }}>
            Photos (private keys): {r.photoKeys || "—"}
            <br />
            RC key: {r.rcKey || "—"}
          </p>
        </article>
      ))}
    </div>
  );
}
