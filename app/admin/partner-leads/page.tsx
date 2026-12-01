import { prisma } from "@/lib/prisma";
import PartnerLeadsAdmin from "@/components/admin/PartnerLeadsAdmin";
import { getAdminRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function PartnerLeadsPage() {
  const role = await getAdminRole();
  const rows = await prisma.vehiclePartnerLead.findMany({ orderBy: { createdAt: "desc" } });
  return (
    <div>
      <h1>Attach Your Car — applications</h1>
      <p style={{ opacity: 0.8, fontSize: 14 }}>
        Vehicle-owner partnership leads from /attach-your-car.
        {role === "developer" ? " Update status after you call the owner." : ""}
        {" "}
        Photo/RC keys are private R2 objects — not public website URLs.
      </p>
      <PartnerLeadsAdmin rows={JSON.parse(JSON.stringify(rows))} />
    </div>
  );
}
