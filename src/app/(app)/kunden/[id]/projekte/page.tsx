import { requireStaff } from "@/lib/auth";
import { listProjects } from "@/lib/data/projects";
import { ProjectCards } from "@/components/projects/project-cards";
import { NewProjectButton } from "@/components/projects/project-sheet";

export const metadata = { title: "Projekte" };

export default async function CustomerProjects({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff("projects.view");
  const { id } = await params;
  const canFinance = s.permissions.has("finance.revenue.view");
  const rows = await listProjects({ customerId: id, withFinance: canFinance });
  return (
    <div className="space-y-4">
      {s.permissions.has("projects.manage") && <div className="flex justify-end"><NewProjectButton customerId={id} canFinance={canFinance} /></div>}
      <ProjectCards rows={rows} showCustomer={false} />
    </div>
  );
}
