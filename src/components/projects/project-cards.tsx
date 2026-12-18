import Link from "next/link";
import { Flag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress, EmptyState } from "@/components/ui/misc";
import { PROJECT_STATUS } from "@/lib/labels";
import { fmtChf, fmtDate, fmtMinutes } from "@/lib/format";
import type { ProjectRow } from "@/lib/data/projects";

export function ProjectCards({ rows, showCustomer = true }: { rows: ProjectRow[]; showCustomer?: boolean }) {
  if (!rows.length) return <div className="rounded-lg border border-border bg-surface"><EmptyState title="Keine Projekte" /></div>;
  return (
    <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
      {rows.map((p) => {
        const pct = p.tasks_total ? Math.round((p.tasks_done / p.tasks_total) * 100) : 0;
        const hours = p.minutes / 60;
        const over = p.budget_hours ? hours > p.budget_hours : false;
        return (
          <Link key={p.id} href={`/projekte/${p.id}`} className="group flex min-w-0 flex-col rounded-lg border border-border bg-surface p-4 shadow-xs transition-colors hover:border-border-strong">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-xs text-subtle">{p.number}</p>
                <p className="truncate font-medium group-hover:text-brand">{p.name}</p>
                {showCustomer && <p className="truncate text-sm text-muted">{p.customer_name}</p>}
              </div>
              <Badge tone={PROJECT_STATUS[p.status]?.tone} dot>{PROJECT_STATUS[p.status]?.label}</Badge>
            </div>
            <div className="mt-4 space-y-1">
              <div className="flex justify-between text-xs text-subtle"><span>Aufgaben {p.tasks_done} / {p.tasks_total}</span><span>{pct} %</span></div>
              <Progress value={pct} tone={pct === 100 ? "green" : "brand"} />
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              <div><dt className="text-subtle">Aufwand</dt><dd className={over ? "font-medium text-[var(--tone-red-fg)]" : ""}>{fmtMinutes(p.minutes)}{p.budget_hours ? ` von ${p.budget_hours} h` : ""}</dd></div>
              <div><dt className="text-subtle">Termin</dt><dd>{p.end_date ? fmtDate(p.end_date) : "–"}</dd></div>
              {p.fin && (
                <div className="col-span-2"><dt className="text-subtle">Budget / Ist</dt><dd className="tabular">{p.fin.budget_chf != null ? fmtChf(p.fin.budget_chf) : "–"} / {fmtChf(p.fin.actual_chf)}{p.fin.fixed_price ? " · Festpreis" : ""}</dd></div>
              )}
            </dl>
            {p.next_milestone && (
              <p className="mt-3 flex items-center gap-1.5 border-t border-border pt-3 text-xs text-muted">
                <Flag className="size-3.5 text-brand" /> {p.next_milestone.title}{p.next_milestone.due_date ? ` · ${fmtDate(p.next_milestone.due_date)}` : ""}
              </p>
            )}
            {p.lead_name && <p className="mt-auto pt-3 text-xs text-subtle">Leitung: {p.lead_name}</p>}
          </Link>
        );
      })}
    </div>
  );
}
