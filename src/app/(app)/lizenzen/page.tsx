import { requireStaff } from "@/lib/auth";
import { listLicenses } from "@/lib/data/contracts";
import { PageHeader } from "@/components/app/page-header";
import { LicensesView } from "@/components/contracts/licenses";

export const metadata = { title: "Lizenzen" };

export default async function Licenses() {
  const s = await requireStaff("contracts.view");
  const canFinance = s.permissions.has("finance.contracts.view");
  const rows = await listLicenses({ withFinance: canFinance });
  const under = rows.filter((r) => r.assigned > r.quantity).length;
  return (
    <>
      <PageHeader title="Lizenzen" description={`${rows.length} Lizenzpositionen${under ? `, ${under} unterlizenziert` : ""}`} />
      <LicensesView rows={rows} canManage={s.permissions.has("contracts.manage")} canFinance={canFinance} />
    </>
  );
}
