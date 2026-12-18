import { requireStaff } from "@/lib/auth";
import { listPlans } from "@/lib/data/maintenance";
import { PlansView } from "@/components/maintenance/plans";

export const metadata = { title: "Wartungen" };

export default async function CustomerMaintenance({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff(["maintenance.manage", "tickets.view"]);
  const { id } = await params;
  return <PlansView plans={await listPlans(id)} canManage={s.permissions.has("maintenance.manage")} customerId={id} />;
}
