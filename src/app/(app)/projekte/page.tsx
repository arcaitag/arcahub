import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { listProjects } from "@/lib/data/projects";
import { PageHeader } from "@/components/app/page-header";
import { ProjectCards } from "@/components/projects/project-cards";
import { NewProjectButton } from "@/components/projects/project-sheet";
import { cn } from "@/lib/utils";

export const metadata = { title: "Projekte" };

const TABS = [{ v: "offen", l: "Laufend" }, { v: "abgeschlossen", l: "Abgeschlossen" }, { v: "", l: "Alle" }];

export default async function Projects({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const s = await requireStaff("projects.view");
  const st = (await searchParams).status ?? "offen";
  const canFinance = s.permissions.has("finance.revenue.view");
  const rows = await listProjects({ withFinance: canFinance, status: st || undefined });
  return (
    <>
      <PageHeader title="Projekte" description={`${rows.length} Projekte`} actions={s.permissions.has("projects.manage") && <NewProjectButton canFinance={canFinance} />} />
      <div className="mb-4 flex gap-1">
        {TABS.map((t) => (
          <Link key={t.v} href={t.v === "offen" ? "/projekte" : `/projekte?status=${t.v}`} className={cn("rounded-md px-2.5 py-1 text-sm", st === t.v ? "bg-surface-3 font-medium" : "text-muted hover:text-fg")}>{t.l}</Link>
        ))}
      </div>
      <ProjectCards rows={rows} />
    </>
  );
}
