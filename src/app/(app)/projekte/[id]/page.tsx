import Link from "next/link";
import { notFound } from "next/navigation";
import { Flag } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getProject } from "@/lib/data/projects";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress, DescList, Avatar } from "@/components/ui/misc";
import { StatusBadge } from "@/components/tickets/badges";
import { TaskBoard } from "@/components/projects/task-board";
import { ProjectHeaderActions } from "@/components/projects/header-actions";
import { PROJECT_STATUS } from "@/lib/labels";
import { fmtChf, fmtDate, fmtMinutes, todayCH } from "@/lib/format";

export const metadata = { title: "Projekt" };

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff("projects.view");
  const p = s.permissions;
  const canFinance = p.has("finance.revenue.view");
  const r = await getProject((await params).id, canFinance);
  if (!r) notFound();
  const { project: pr, tasks, members, tickets, timeByUser, docs } = r;
  const supabase = await createClient();
  const staff = ((await supabase.rpc("staff_directory")).data ?? []) as { id: string; full_name: string; initials: string }[];
  const isMember = members.some((m) => m.id === s.id) || pr.lead_id === s.id;
  const canManage = p.has("projects.manage");
  const canEditTasks = canManage || isMember;
  const hours = pr.minutes / 60;
  const budgetPct = pr.budget_hours ? Math.round((hours / pr.budget_hours) * 100) : null;
  const milestones = tasks.filter((t) => t.is_milestone).sort((a, b) => (a.due_date ?? "9").localeCompare(b.due_date ?? "9"));
  const today = todayCH();

  return (
    <>
      <PageHeader
        crumbs={[{ href: "/projekte", label: "Projekte" }, { href: `/kunden/${pr.customer_id}/projekte`, label: pr.customer_name }, { label: pr.number }]}
        title={pr.name}
        meta={
          <>
            <Badge tone={PROJECT_STATUS[pr.status]?.tone} dot>{PROJECT_STATUS[pr.status]?.label}</Badge>
            <span className="text-xs text-subtle">{pr.start_date ? fmtDate(pr.start_date) : "offen"} – {pr.end_date ? fmtDate(pr.end_date) : "offen"}{pr.lead_name ? ` · Leitung ${pr.lead_name}` : ""}</span>
          </>
        }
        actions={<ProjectHeaderActions project={pr} members={members.map((m) => m.id)} canEdit={canManage || pr.lead_id === s.id} canManage={canManage} canFinance={canFinance} canTicket={p.has("tickets.edit")} />}
      />
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card><CardBody><p className="text-xs text-subtle">Fortschritt</p><p className="mt-1 text-xl font-semibold tabular">{pr.tasks_total ? Math.round((pr.tasks_done / pr.tasks_total) * 100) : 0} %</p><Progress className="mt-2" value={pr.tasks_total ? (pr.tasks_done / pr.tasks_total) * 100 : 0} /><p className="mt-1 text-xs text-subtle">{pr.tasks_done} von {pr.tasks_total} Aufgaben</p></CardBody></Card>
        <Card><CardBody><p className="text-xs text-subtle">Aufwand</p><p className="mt-1 text-xl font-semibold tabular">{fmtMinutes(pr.minutes)}</p>{budgetPct !== null && <><Progress className="mt-2" value={Math.min(100, budgetPct)} tone={budgetPct > 100 ? "brand" : budgetPct > 80 ? "amber" : "green"} /><p className="mt-1 text-xs text-subtle">{budgetPct} % von {pr.budget_hours} h Budget</p></>}</CardBody></Card>
        {pr.fin ? (
          <Card><CardBody><p className="text-xs text-subtle">Budget / Ist (CHF)</p><p className="mt-1 text-xl font-semibold tabular">{fmtChf(pr.fin.actual_chf)}</p><p className="mt-1 text-xs text-subtle">{pr.fin.budget_chf != null ? `Budget ${fmtChf(pr.fin.budget_chf)}` : "Kein Budget erfasst"}{pr.fin.fixed_price ? " · Festpreis" : ""}</p></CardBody></Card>
        ) : (
          <Card><CardBody><p className="text-xs text-subtle">Tickets</p><p className="mt-1 text-xl font-semibold tabular">{tickets.length}</p><p className="mt-1 text-xs text-subtle">{tickets.filter((t) => !["geloest", "abgeschlossen", "storniert"].includes(t.status)).length} offen</p></CardBody></Card>
        )}
        <Card><CardBody><p className="text-xs text-subtle">Team</p><div className="mt-2 flex -space-x-1.5">{members.map((m) => <Avatar key={m.id} initials={m.initials} title={m.name} className="size-7 border-2 border-surface text-[10px]" />)}{!members.length && <span className="text-sm text-subtle">Kein Team</span>}</div></CardBody></Card>
      </div>
      {pr.description && <p className="mb-5 max-w-3xl whitespace-pre-wrap text-sm text-muted">{pr.description}</p>}
      <h2 className="mb-3 text-sm font-semibold">Aufgaben</h2>
      <TaskBoard projectId={pr.id} tasks={tasks} canEdit={canEditTasks} staff={staff.map((x) => ({ value: x.id, label: x.full_name, hint: x.initials }))} />
      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        <Card>
          <CardHeader title="Meilensteine" />
          {milestones.length ? (
            <ol className="border-t border-border px-4 py-3">
              {milestones.map((m) => (
                <li key={m.id} className="flex items-start gap-3 py-1.5 text-sm">
                  <Flag className={`mt-0.5 size-3.5 shrink-0 ${m.status === "erledigt" ? "text-[var(--tone-green-dot)]" : "text-brand"}`} />
                  <span className={`flex-1 ${m.status === "erledigt" ? "text-muted line-through" : ""}`}>{m.title}</span>
                  <span className={`text-xs ${m.status !== "erledigt" && m.due_date && m.due_date < today ? "text-[var(--tone-red-fg)]" : "text-subtle"}`}>{m.due_date ? fmtDate(m.due_date) : "–"}</span>
                </li>
              ))}
            </ol>
          ) : <p className="border-t border-border px-4 py-3 text-sm text-subtle">Keine Meilensteine. Markieren Sie Aufgaben als Meilenstein.</p>}
        </Card>
        <Card>
          <CardHeader title="Tickets" />
          {tickets.length ? (
            <ul className="divide-y divide-border border-t border-border text-sm">
              {tickets.slice(0, 12).map((t) => (
                <li key={t.id}><Link href={`/tickets/${t.number}`} className="flex items-center gap-2 px-4 py-2 hover:bg-surface-2"><span className="font-mono text-xs text-subtle">ARCA-{t.number}</span><span className="min-w-0 flex-1 truncate">{t.subject}</span><StatusBadge status={t.status} /></Link></li>
              ))}
            </ul>
          ) : <p className="border-t border-border px-4 py-3 text-sm text-subtle">Keine Tickets</p>}
        </Card>
        <Card>
          <CardHeader title="Aufwand nach Person" />
          <CardBody>
            {timeByUser.length ? <DescList items={timeByUser.map((u) => ({ label: u.name, value: <span className="tabular">{fmtMinutes(u.minutes)}</span> }))} /> : <p className="text-sm text-subtle">Noch keine Zeit erfasst</p>}
            {docs.length > 0 && (
              <div className="mt-4 border-t border-border pt-3">
                <p className="mb-1 text-xs font-medium text-subtle">Dokumentation</p>
                {docs.map((d) => <Link key={d.id} href={d.space === "kb" ? `/wissen/${d.id}` : `/dokumentation/${d.id}`} className="block py-0.5 text-sm hover:text-brand">{d.title}</Link>)}
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
