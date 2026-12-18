import { requireStaff } from "@/lib/auth";
import { listContracts } from "@/lib/data/contracts";
import { PageHeader } from "@/components/app/page-header";
import { ContractsView } from "@/components/contracts/contracts";
import { todayCH } from "@/lib/format";

export const metadata = { title: "Verträge" };

export default async function Contracts() {
  const s = await requireStaff("contracts.view");
  const canFinance = s.permissions.has("finance.contracts.view");
  const rows = await listContracts({ withFinance: canFinance });
  const today = todayCH();
  const soon = rows.filter((r) => r.status === "aktiv" && r.notice_deadline && r.notice_deadline >= today && (new Date(r.notice_deadline).getTime() - new Date(today).getTime()) / 864e5 <= r.reminder_days).length;
  return (
    <>
      <PageHeader title="Verträge" description={`${rows.filter((r) => r.status === "aktiv").length} aktive Verträge${soon ? `, ${soon} mit Kündigungsfrist in Kürze` : ""}. Erinnerungen gehen automatisch an die verantwortliche Person.`} />
      <ContractsView rows={rows} canManage={s.permissions.has("contracts.manage")} canFinance={canFinance} />
    </>
  );
}
