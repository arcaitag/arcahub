"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Select, Input } from "@/components/ui/input";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { updateTicket } from "@/lib/actions/tickets";
import { lookupBase, lookupCustomerRelations, lookupCustomers } from "@/lib/actions/lookups";
import { PRIORITY, PRIORITY_ORDER, TICKET_STATUS, TICKET_STATUS_ORDER, TICKET_SOURCE } from "@/lib/labels";
import { fmtDateTime, isoToZurichLocal, zurichLocalToIso } from "@/lib/format";
import { cn } from "@/lib/utils";

type T = {
  id: string; status: string; priority: string; assignee_id: string | null; category_id: string | null; contact_id: string | null; location_id: string | null;
  project_id: string | null; customer_id: string; follow_up_at: string | null; follow_up_note: string | null; scheduled_at: string | null; source: string;
  due_at: string | null; response_due_at: string | null; first_response_at: string | null; created_at: string; customer_name: string; sla_name: string | null;
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[104px_1fr] items-center gap-2 py-1">
      <span className="text-xs text-subtle">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function TicketProperties({ t, canEdit }: { t: T; canEdit: boolean }) {
  const router = useRouter();
  const [base, setBase] = React.useState<Awaited<ReturnType<typeof lookupBase>> | null>(null);
  const [rel, setRel] = React.useState<Awaited<ReturnType<typeof lookupCustomerRelations>> | null>(null);
  const [customers, setCustomers] = React.useState<ComboOption[]>([]);

  React.useEffect(() => {
    if (!canEdit) return;
    lookupBase().then(setBase);
    lookupCustomers().then(setCustomers);
  }, [canEdit]);
  React.useEffect(() => {
    if (canEdit) lookupCustomerRelations(t.customer_id).then(setRel);
  }, [canEdit, t.customer_id]);

  const save = async (patch: Parameters<typeof updateTicket>[1]) => {
    const r = await updateTicket(t.id, patch);
    if (!r.ok) toast.error(r.error);
    else router.refresh();
  };

  const sel = "h-7 w-full text-sm border-transparent bg-transparent shadow-none hover:border-border hover:bg-surface focus:border-border";
  const slaBreached = t.due_at && new Date(t.due_at) < new Date() && !["geloest", "abgeschlossen", "storniert"].includes(t.status);

  return (
    <div className="divide-y divide-border">
      <div className="px-4 py-3">
        <Row label="Status">
          <Select disabled={!canEdit} className={sel} value={t.status} onChange={(e) => save({ status: e.target.value as never })}>
            {TICKET_STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {TICKET_STATUS[s].label}
              </option>
            ))}
          </Select>
        </Row>
        <Row label="Priorität">
          <Select disabled={!canEdit} className={sel} value={t.priority} onChange={(e) => save({ priority: e.target.value as never })}>
            {PRIORITY_ORDER.map((p) => (
              <option key={p} value={p}>
                {PRIORITY[p].label}
              </option>
            ))}
          </Select>
        </Row>
        <Row label="Zuständig">
          <Combo disabled={!canEdit} className={sel} options={base?.staff ?? []} value={t.assignee_id} onChange={(v) => save({ assignee_id: v })} placeholder="Nicht zugewiesen" />
        </Row>
        <Row label="Kategorie">
          <Combo disabled={!canEdit} className={sel} options={base?.ticketCategories ?? []} value={t.category_id} onChange={(v) => save({ category_id: v })} placeholder="Keine" />
        </Row>
      </div>
      <div className="px-4 py-3">
        <Row label="Kunde">
          {canEdit ? (
            <Combo
              className={sel}
              options={customers}
              value={t.customer_id}
              clearable={false}
              onChange={(v) => v && v !== t.customer_id && save({ customer_id: v })}
            />
          ) : (
            <Link href={`/kunden/${t.customer_id}`} className="text-sm hover:text-brand">
              {t.customer_name}
            </Link>
          )}
        </Row>
        <Row label="Ansprechpartner">
          <Combo disabled={!canEdit} className={sel} options={rel?.contacts ?? []} value={t.contact_id} onChange={(v) => save({ contact_id: v })} placeholder="Keiner" />
        </Row>
        <Row label="Standort">
          <Combo disabled={!canEdit} className={sel} options={rel?.locations ?? []} value={t.location_id} onChange={(v) => save({ location_id: v })} placeholder="Keiner" />
        </Row>
        <Row label="Projekt">
          <Combo disabled={!canEdit} className={sel} options={rel?.projects ?? []} value={t.project_id} onChange={(v) => save({ project_id: v })} placeholder="Kein Projekt" />
        </Row>
      </div>
      <div className="px-4 py-3">
        <Row label="Geplant am">
          <Input
            type="datetime-local"
            disabled={!canEdit}
            className={cn(sel, "px-2")}
            defaultValue={isoToZurichLocal(t.scheduled_at)}
            onBlur={(e) => {
              const v = e.target.value ? zurichLocalToIso(e.target.value) : null;
              if (v !== t.scheduled_at) save({ scheduled_at: v });
            }}
          />
        </Row>
        <Row label="Wiedervorlage">
          <Input
            type="datetime-local"
            disabled={!canEdit}
            className={cn(sel, "px-2", t.follow_up_at && new Date(t.follow_up_at) <= new Date() && "text-[var(--tone-amber-fg)]")}
            defaultValue={isoToZurichLocal(t.follow_up_at)}
            onBlur={(e) => {
              const v = e.target.value ? zurichLocalToIso(e.target.value) : null;
              if (v !== t.follow_up_at) save({ follow_up_at: v });
            }}
          />
        </Row>
        {(t.follow_up_at || t.follow_up_note) && (
          <Row label="Notiz WV">
            <Input
              disabled={!canEdit}
              className={cn(sel, "px-2")}
              defaultValue={t.follow_up_note ?? ""}
              placeholder="Woran erinnern?"
              onBlur={(e) => e.target.value !== (t.follow_up_note ?? "") && save({ follow_up_note: e.target.value || null })}
            />
          </Row>
        )}
      </div>
      <div className="space-y-1.5 px-4 py-3 text-xs">
        <div className="flex justify-between gap-2">
          <span className="text-subtle">SLA</span>
          <span>{t.sla_name ?? "–"}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-subtle">Reaktion bis</span>
          <span className={cn(!t.first_response_at && t.response_due_at && new Date(t.response_due_at) < new Date() && "text-[var(--tone-red-fg)]")}>
            {t.first_response_at ? `erfolgt ${fmtDateTime(t.first_response_at)}` : fmtDateTime(t.response_due_at)}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-subtle">Lösung bis</span>
          <span className={cn(slaBreached && "font-medium text-[var(--tone-red-fg)]")}>{fmtDateTime(t.due_at)}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-subtle">Eröffnet</span>
          <span>
            {fmtDateTime(t.created_at)} · {TICKET_SOURCE[t.source] ?? t.source}
          </span>
        </div>
      </div>
    </div>
  );
}
