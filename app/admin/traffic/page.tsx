import { redirect } from "next/navigation";
import { getAdminRole } from "@/lib/auth";
import { loadAdminTrafficData, readAnalytics, toCookieTrafficData } from "@/lib/analytics";
import CookieTrafficTable from "@/components/admin/CookieTrafficTable";

export const dynamic = "force-dynamic";

/** Cookie views: admin + CEO. Call / WhatsApp (no consent) history: full admin only (permanent DB). */
export default async function AdminTrafficPage() {
  const role = await getAdminRole();
  if (!role) redirect("/admin/login");

  const isFullAdmin = role === "admin";
  const data = isFullAdmin ? await loadAdminTrafficData() : toCookieTrafficData(await readAnalytics());

  return (
    <div>
      <h1>{isFullAdmin ? "Traffic & WA / Call stats" : "Cookie traffic"}</h1>
      <p style={{ opacity: 0.8, fontSize: 14 }}>
        {isFullAdmin
          ? "WhatsApp / Call taps are stored permanently (no cookie). Page views still need Accept. Not a list of names or phone numbers."
          : "Page views and unique visitors (cookie Accept only). WhatsApp / Call history is full admin only."}
      </p>
      <CookieTrafficTable data={data} showLeads={isFullAdmin} />
    </div>
  );
}
