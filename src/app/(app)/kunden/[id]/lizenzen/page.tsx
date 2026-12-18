import { requireStaff } from "@/lib/auth";
import { listLicenses } from "@/lib/data/contracts";
import { LicensesView } from "@/components/contracts/licenses";

export const metadata = { title: "Lizenzen" };

export default async function CustomerLicenses({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff("contracts.view");
  const { id } = await params;
  const canFinance = s.permissions.has("finance.contracts.view");
  return <LicensesView rows={await listLicenses({ customerId: id, withFinance: canFinance })} canManage={s.permissions.has("contracts.manage")} canFinance={canFinance} customerId={id} />;
}
