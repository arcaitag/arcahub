import { requireStaff } from "@/lib/auth";
import { listPlans } from "@/lib/data/maintenance";
import { PageHeader } from "@/components/app/page-header";
import { PlansView } from "@/components/maintenance/plans";
import { todayCH } from "@/lib/format";

export const metadata = { title: "Wartungen" };

export default async function Maintenance() {
  const s = await requireStaff(["maintenance.manage", "tickets.view"]);
  const plans = await listPlans();
  const today = todayCH();
  const overdue = plans.filter((p) => p.is_active && p.next_due < today).length;
  return (
    <>
      <PageHeader
        title="Wartungen"
        description={`${plans.filter((p) => p.is_active).length} aktive Pläne${overdue ? `, ${overdue} überfällig` : ""}. Tickets werden täglich um 06:00 automatisch erstellt.`}
      />
      <PlansView plans={plans} canManage={s.permissions.has("maintenance.manage")} />
    </>
  );
}
