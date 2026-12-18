import Link from "next/link";
import { notFound } from "next/navigation";
import { KeyRound, Star, ShieldAlert } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getCustomer } from "@/lib/data/customers";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DescList, EmptyState, Progress, Notice } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/tickets/badges";
import { OPEN_STATUSES, REQUIREMENT_STATUS } from "@/lib/labels";
import { addDays, fmtDate, fmtHours, monthStart, todayCH } from "@/lib/format";

export default async function CustomerOverview({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff("customers.view");
  const { id } = await params;
  const c = await getCustomer(id);
  if (!c) notFound();
  const supabase = await createClient();
  const today = todayCH();
  const [tickets, contacts, reqs, time, maint, contracts] = await Promise.all([
    s.permissions.has("tickets.view") ? supabase.from("tickets").select("id, number, subject, status, priority").eq("customer_id", id).is("archived_at", null).in("status", OPEN_STATUSES).order("updated_at", { ascending: false }).limit(6) : null,
    supabase.from("contacts").select("id, full_name, job_title, email, phone, mobile, is_primary, is_escalation, is_vip").eq("customer_id", id).is("archived_at", null).or("is_primary.eq.true,is_escalation.eq.true,is_vip.eq.true").order("is_primary", { ascending: false }).limit(5),
    supabase.from("doc_requirement_status").select("id, label, status, document_id, document_title").eq("customer_id", id).order("sort"),
    s.permissions.has("time.own") ? supabase.from("time_entries").select("duration_minutes, billable, entry_date").eq("customer_id", id).gte("entry_date", addDays(monthStart(today), -62)) : null,
    supabase.from("maintenance_plans").select("id, title, next_due").eq("customer_id", id).eq("is_active", true).order("next_due").limit(4),
    s.permissions.has("contracts.view") ? supabase.from("contracts").select("id, title, end_date, notice_deadline, status").eq("customer_id", id).eq("status", "aktiv").order("end_date").limit(4) : null,
  ]);
  const rs = (reqs.data ?? []).filter((r) => r.status !== "nicht_relevant");
  const pct = rs.length ? Math.round((rs.filter((r) => r.status === "vollstaendig").length / rs.length) * 100) : null;
  const ms = monthStart(today);
  const thisMonth = (time?.data ?? []).filter((e) => e.entry_date >= ms);
  const prevMonth = (time?.data ?? []).filter((e) => e.entry_date >= monthStart(addDays(ms, -1)) && e.entry_date < ms);
  const sum = (xs: { duration_minutes: number }[]) => xs.reduce((a, e) => a + e.duration_minutes, 0);

  return (
    <div className="grid gap-5 xl:grid-cols-3">
      <div className="space-y-5 xl:col-span-2">
        {c.internal_notes && (
          <Notice tone="amber" icon={<ShieldAlert />} title="Interne Notiz">
            <span className="whitespace-pre-wrap">{c.internal_notes}</span>
          </Notice>
        )}
        {tickets && (
          <Card>
            <CardHeader title="Offene Tickets" actions={<Link href={`/kunden/${id}/tickets`} className="text-xs font-medium text-brand hover:underline">Alle Tickets</Link>} />
            {(tickets.data ?? []).length === 0 ? (
              <EmptyState title="Keine offenen Tickets" />
            ) : (
              <ul className="divide-y divide-border">
                {(tickets.data ?? []).map((t) => (
                  <li key={t.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                    <Link href={`/tickets/${t.number}`} className="w-24 shrink-0 tabular text-subtle hover:text-brand">
                      ARCA-{t.number}
                    </Link>
                    <span className="min-w-0 flex-1 truncate">{t.subject}</span>
                    <StatusBadge status={t.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
        <Card>
          <CardHeader
            title="Dokumentation"
            description={pct === null ? "Für diesen Kunden sind keine Pflichtdokumente definiert" : `${pct} % der Pflichtdokumente vollständig`}
            actions={<Link href={`/kunden/${id}/dokumentation`} className="text-xs font-medium text-brand hover:underline">Dokumentation öffnen</Link>}
          />
          {pct !== null && (
            <CardBody className="space-y-3">
              <Progress value={pct} tone={pct >= 80 ? "green" : pct >= 50 ? "amber" : "brand"} />
              <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                {rs.map((r) => (
                  <li key={r.id} className="flex items-center gap-2 text-sm">
                    <span className="size-1.5 shrink-0 rounded-full" style={{ background: `var(--tone-${REQUIREMENT_STATUS[r.status]?.tone ?? "gray"}-dot)` }} />
                    {r.document_id ? (
                      <Link href={`/dokumentation/${r.document_id}`} className="min-w-0 flex-1 truncate hover:text-brand">
                        {r.label}
                      </Link>
                    ) : (
                      <span className="min-w-0 flex-1 truncate text-muted">{r.label}</span>
                    )}
                    <span className="shrink-0 text-xs text-subtle">{REQUIREMENT_STATUS[r.status]?.label}</span>
                  </li>
                ))}
              </ul>
            </CardBody>
          )}
        </Card>
      </div>
      <div className="space-y-5">
        <Card>
          <CardHeader title="Eckdaten" />
          <CardBody>
            <DescList
              items={[
                { label: "Kundennummer", value: c.number },
                { label: "Branche", value: c.industry ?? "–" },
                { label: "SLA", value: c.sla_policies?.name ?? "Standard" },
                { label: "Verantwortlich", value: c.account_manager?.full_name ?? "–" },
                { label: "Stellvertretung", value: c.deputy?.full_name ?? "–" },
                { label: "Supportzeiten", value: c.support_hours ?? "–" },
                ...(time ? [{ label: "Aufwand Monat", value: `${fmtHours(sum(thisMonth))} (Vormonat ${fmtHours(sum(prevMonth))})` }] : []),
              ]}
            />
            {c.password_manager_ref && (
              <p className="mt-4 flex items-start gap-2 rounded-md bg-surface-2 px-3 py-2 text-sm">
                <KeyRound className="mt-0.5 size-4 shrink-0 text-subtle" />
                <span>
                  <span className="text-subtle">Zugangsdaten im Passwortmanager:</span> {c.password_manager_ref}
                </span>
              </p>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Wichtige Ansprechpartner" actions={<Link href={`/kunden/${id}/ansprechpartner`} className="text-xs font-medium text-brand hover:underline">Alle</Link>} />
          <ul className="divide-y divide-border">
            {(contacts.data ?? []).length === 0 && <li className="px-4 py-4 text-sm text-subtle">Keine Haupt- oder Eskalationskontakte</li>}
            {(contacts.data ?? []).map((p) => (
              <li key={p.id} className="px-4 py-2.5 text-sm">
                <p className="flex items-center gap-1.5 font-medium">
                  {p.full_name}
                  {p.is_vip && <Star className="size-3.5 fill-[var(--tone-amber-dot)] text-[var(--tone-amber-dot)]" />}
                  {p.is_primary && <Badge tone="blue">Hauptkontakt</Badge>}
                  {p.is_escalation && <Badge tone="red">Eskalation</Badge>}
                </p>
                <p className="text-xs text-subtle">{[p.job_title, p.phone ?? p.mobile, p.email].filter(Boolean).join(" · ")}</p>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Nächste Wartungen" />
          <ul className="divide-y divide-border">
            {(maint.data ?? []).length === 0 && <li className="px-4 py-4 text-sm text-subtle">Keine aktiven Wartungspläne</li>}
            {(maint.data ?? []).map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                <span className="truncate">{m.title}</span>
                <span className="shrink-0 text-xs tabular text-subtle">{fmtDate(m.next_due)}</span>
              </li>
            ))}
          </ul>
        </Card>
        {contracts && (contracts.data ?? []).length > 0 && (
          <Card>
            <CardHeader title="Aktive Verträge" />
            <ul className="divide-y divide-border">
              {(contracts.data ?? []).map((k) => (
                <li key={k.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                  <Link href={`/vertraege?id=${k.id}`} className="truncate hover:text-brand">
                    {k.title}
                  </Link>
                  {k.notice_deadline && k.notice_deadline <= addDays(today, 90) ? <Badge tone="amber">Frist {fmtDate(k.notice_deadline)}</Badge> : <span className="shrink-0 text-xs text-subtle">{k.end_date ? `bis ${fmtDate(k.end_date)}` : "unbefristet"}</span>}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
