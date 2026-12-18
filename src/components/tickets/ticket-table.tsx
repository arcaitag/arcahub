"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { X } from "lucide-react";
import { DataTable, columnHelper, type DataColumn } from "@/components/ui/data-table";
import { StatusBadge, PriorityLabel, SlaHint } from "@/components/tickets/badges";
import { Avatar, EmptyState } from "@/components/ui/misc";
import { Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { bulkUpdateTickets } from "@/lib/actions/tickets";
import { PRIORITY, PRIORITY_ORDER, TICKET_STATUS, TICKET_STATUS_ORDER } from "@/lib/labels";
import { fmtMinutes, fmtRelative } from "@/lib/format";
import type { TicketRow } from "@/lib/data/tickets";

const h = columnHelper<TicketRow>();
const PRIO_RANK: Record<string, number> = { tief: 1, normal: 2, hoch: 3, kritisch: 4 };

const columns: DataColumn<TicketRow>[] = [
  h.accessor("number", {
    header: "Ticket",
    cell: (c) => (
      <Link href={`/tickets/${c.getValue()}`} className="whitespace-nowrap font-medium tabular text-muted hover:text-brand">
        ARCA-{c.getValue()}
      </Link>
    ),
    meta: { className: "w-[104px]" },
  }),
  h.accessor("subject", {
    header: "Betreff",
    cell: (c) => (
      <div className="min-w-[220px] max-w-[520px]">
        <p className="truncate font-medium text-fg">{c.getValue()}</p>
        <div className="flex items-center gap-2">
          {c.row.original.category_name && <span className="truncate text-xs text-subtle">{c.row.original.category_name}</span>}
          <SlaHint dueAt={c.row.original.due_at} status={c.row.original.status} />
        </div>
      </div>
    ),
  }),
  h.accessor("customer_name", { header: "Kunde", cell: (c) => <span className="block max-w-[200px] truncate text-muted">{c.getValue()}</span>, meta: { className: "hidden md:table-cell" } }),
  h.accessor("status", { header: "Status", cell: (c) => <StatusBadge status={c.getValue()} />, sortFn: (a: { original: TicketRow }, b: { original: TicketRow }) => TICKET_STATUS_ORDER.indexOf(a.original.status) - TICKET_STATUS_ORDER.indexOf(b.original.status) }),
  h.accessor("priority", { header: "Priorität", cell: (c) => <PriorityLabel priority={c.getValue()} />, sortFn: (a: { original: TicketRow }, b: { original: TicketRow }) => PRIO_RANK[a.original.priority] - PRIO_RANK[b.original.priority], meta: { className: "hidden lg:table-cell" } }),
  h.accessor("assignee_name", {
    header: "Zuständig",
    cell: (c) =>
      c.getValue() ? (
        <span className="flex items-center gap-2">
          <Avatar initials={c.row.original.assignee_initials ?? "?"} className="size-6 text-[10px]" />
          <span className="hidden truncate text-muted xl:inline">{c.getValue()}</span>
        </span>
      ) : (
        <span className="text-xs text-subtle">Nicht zugewiesen</span>
      ),
    meta: { className: "hidden sm:table-cell" },
  }),
  h.accessor("minutes", { header: "Aufwand", cell: (c) => <span className="tabular text-muted">{c.getValue() ? fmtMinutes(c.getValue()) : "–"}</span>, meta: { className: "hidden lg:table-cell text-right w-24", mobile: "hide" } }),
  h.accessor("updated_at", { header: "Geändert", cell: (c) => <span className="whitespace-nowrap text-xs text-subtle">{fmtRelative(c.getValue())}</span>, meta: { className: "hidden xl:table-cell w-32", mobile: "hide" } }),
];

export function TicketTable({ rows, canEdit, staff }: { rows: TicketRow[]; canEdit: boolean; staff: { value: string; label: string }[] }) {
  const router = useRouter();
  const [sel, setSel] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState(false);

  const apply = async (patch: { status?: string; assignee_id?: string | null; priority?: string }) => {
    setBusy(true);
    const r = await bulkUpdateTickets(sel, patch);
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(`${sel.length} Ticket${sel.length === 1 ? "" : "s"} aktualisiert`);
    router.refresh();
  };

  return (
    <>
      {canEdit && sel.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-brand-soft/40 px-4 py-2 text-sm">
          <span className="font-medium">{sel.length} ausgewählt</span>
          <Select aria-label="Status setzen" className="h-7 w-auto text-xs" value="" disabled={busy} onChange={(e) => e.target.value && apply({ status: e.target.value })}>
            <option value="">Status setzen …</option>
            {TICKET_STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {TICKET_STATUS[s].label}
              </option>
            ))}
          </Select>
          <Select aria-label="Zuweisen" className="h-7 w-auto text-xs" value="" disabled={busy} onChange={(e) => e.target.value && apply({ assignee_id: e.target.value === "-" ? null : e.target.value })}>
            <option value="">Zuweisen …</option>
            <option value="-">Niemand</option>
            {staff.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
          <Select aria-label="Priorität setzen" className="h-7 w-auto text-xs" value="" disabled={busy} onChange={(e) => e.target.value && apply({ priority: e.target.value })}>
            <option value="">Priorität …</option>
            {PRIORITY_ORDER.map((p) => (
              <option key={p} value={p}>
                {PRIORITY[p].label}
              </option>
            ))}
          </Select>
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => router.refresh()}>
            <X /> Auswahl aufheben
          </Button>
        </div>
      )}
      <DataTable
        data={rows}
        columns={columns}
        selectable={canEdit}
        onSelectionChange={setSel}
        rowHref={(r) => `/tickets/${r.number}`}
        rowClassName={(r) => (r.merged || r.archived ? "opacity-60" : undefined)}
        empty={<EmptyState title="Keine Tickets gefunden" description="Passen Sie die Filter an oder erstellen Sie ein neues Ticket." />}
      />
    </>
  );
}
