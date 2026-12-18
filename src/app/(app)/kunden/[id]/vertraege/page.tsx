import { requireStaff } from "@/lib/auth";
import { listContracts } from "@/lib/data/contracts";
import { ContractsView } from "@/components/contracts/contracts";

export const metadata = { title: "Verträge" };

export default async function CustomerContracts({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff("contracts.view");
  const { id } = await params;
  const canFinance = s.permissions.has("finance.contracts.view");
  return <ContractsView rows={await listContracts({ customerId: id, withFinance: canFinance })} canManage={s.permissions.has("contracts.manage")} canFinance={canFinance} customerId={id} />;
}
