import Link from "next/link";
import { ArrowUpRight, Inbox, Timer, AlertTriangle, UserX, Clock3, Wrench, AlarmClock, FileWarning } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, Progress } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { StatusBadge, PriorityLabel, SlaHint } from "@/components/tickets/badges";
import { SimpleBars, Donut } from "@/components/charts";
import { OPEN_STATUSES, TICKET_STATUS } from "@/lib/labels";
import { addDays, fmtChf, fmtDate, fmtHours, fmtLongDate, monthEnd, monthStart, todayCH, weekStart } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Dashboard" };

const TONE_COLOR: Record<string, string> = {
  neu: "var(--tone-blue-dot)", zugewiesen: "var(--tone-violet-dot)", in_bearbeitung: "var(--tone-amber-dot)", warten_kunde: "var(--tone-orange-dot)",
  warten_drittanbieter: "var(--tone-teal-dot)", geplant: "var(--tone-gray-dot)",
};

function Kpi({ href, label, value, hint, icon: Icon, tone }: { href: string; label: string; value: React.ReactNode; hint?: React.ReactNode; icon: React.ComponentType<{ className?: string }>; tone?: "red" | "amber" }) {
  return (
    <Link href={href} className="group rounded-lg border border-border bg-surface p-4 shadow-xs transition-colors hover:border-border-strong">
      <div className="flex items-center justify-between text-subtle">
        <span className="text-xs font-medium">{label}</span>
        <Icon className={cn("size-4", tone === "red" && "text-[var(--tone-red-dot)]", tone === "amber" && "text-[var(--tone-amber-dot)]")} />
      </div>
      <p className="mt-2 break-words text-xl font-semibold leading-7 tracking-tight tabular sm:text-[26px] sm:leading-8">{value}</p>
      <p className="mt-1 flex items-center gap-1 text-xs text-subtle">
        {hint}
        <ArrowUpRight className="ml-auto size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
      </p>
    </Link>
  );
}

export default async function DashboardPage() {
  const s = await requireStaff();
  const supabase = await createClient();
  const today = todayCH();
  const nowIso = new Date().toISOString();
  const canTickets = s.permissions.has("tickets.view");
  const canEditTickets = s.permissions.has("tickets.edit");
  const finance = s.permissions.has("finance.reports");
  const wk = weekStart(today);
  const from7 = addDays(today, -6);

  const open = `(${OPEN_STATUSES.join(",")})`;
  const q = {
    mine: supabase.from("tickets").select("id", { count: "exact", head: true }).eq("assignee_id", s.id).is("archived_at", null).in("status", OPEN_STATUSES),
    unassigned: supabase.from("tickets").select("id", { count: "exact", head: true }).is("assignee_id", null).is("archived_at", null).in("status", OPEN_STATUSES),
    overdue: supabase.from("tickets").select("id", { count: "exact", head: true }).lt("due_at", nowIso).is("archived_at", null).in("status", OPEN_STATUSES),
    followups: supabase.from("tickets").select("id", { count: "exact", head: true }).lte("follow_up_at", nowIso).is("archived_at", null).not("status", "in", "(abgeschlossen,storniert)").or(`assignee_id.eq.${s.id},created_by.eq.${s.id}`),
    inbox: canEditTickets ? supabase.from("email_messages").select("id", { count: "exact", head: true }).eq("status", "zuordnung_offen") : null,
    myList: supabase.from("tickets").select("id, number, subject, status, priority, due_at, updated_at, customers(name)").eq("assignee_id", s.id).is("archived_at", null).in("status", OPEN_STATUSES).order("priority", { ascending: false }).order("updated_at", { ascending: false }).limit(8),
    openStatuses: supabase.from("tickets").select("status").is("archived_at", null).in("status", OPEN_STATUSES),
    time: supabase.from("time_entries").select("entry_date, duration_minutes, billable").eq("user_id", s.id).gte("entry_date", from7 < wk ? from7 : wk).lte("entry_date", today),
    maint: supabase.from("maintenance_plans").select("id, title, next_due, customers(name)").eq("is_active", true).lte("next_due", addDays(today, 21)).order("next_due").limit(6),
    profile: supabase.from("profiles").select("weekly_hours").eq("id", s.id).single(),
  };
  void open;

  const [mine, unassigned, overdue, followups, inbox, myList, openStatuses, time, maint, profile] = await Promise.all([
    q.mine, q.unassigned, q.overdue, q.followups, q.inbox, q.myList, q.openStatuses, q.time, q.maint, q.profile,
  ]);

  // Eigene Zeit
  const entries = time.data ?? [];
  const todayMin = entries.filter((e) => e.entry_date === today).reduce((a, e) => a + e.duration_minutes, 0);
  const weekMin = entries.filter((e) => e.entry_date >= wk).reduce((a, e) => a + e.duration_minutes, 0);
  const target = Number(profile.data?.weekly_hours ?? 42) * 60;
  const days = Array.from({ length: 7 }, (_, i) => addDays(from7, i));
  const dayFmt = new Intl.DateTimeFormat("de-CH", { weekday: "short", timeZone: "UTC" });
  const chart = days.map((d) => {
    const es = entries.filter((e) => e.entry_date === d);
    return {
      tag: dayFmt.format(new Date(d + "T12:00:00Z")).replace(".", ""),
      verrechenbar: Math.round((es.filter((e) => e.billable).reduce((a, e) => a + e.duration_minutes, 0) / 60) * 10) / 10,
      intern: Math.round((es.filter((e) => !e.billable).reduce((a, e) => a + e.duration_minutes, 0) / 60) * 10) / 10,
    };
  });

  const counts = new Map<string, number>();
  for (const t of openStatuses.data ?? []) counts.set(t.status, (counts.get(t.status) ?? 0) + 1);
  const donut = OPEN_STATUSES.filter((st) => counts.get(st)).map((st) => ({ name: TICKET_STATUS[st].label, value: counts.get(st)!, color: TONE_COLOR[st] }));

  // Management
  let fin: { month: Record<string, number>; prev: Record<string, number>; docAvg: number; deadlines: { id: string; title: string; notice_deadline: string; customers: { name: string } | null }[] } | null = null;
  if (finance) {
    const ms = monthStart(today);
    const prevStart = monthStart(addDays(ms, -1));
    const [m1, m0, req, dl] = await Promise.all([
      supabase.rpc("finance_overview", { p_from: ms, p_to: monthEnd(today) }),
      supabase.rpc("finance_overview", { p_from: prevStart, p_to: addDays(ms, -1) }),
      supabase.from("doc_requirement_status").select("status"),
      supabase.from("contracts").select("id, title, notice_deadline, customers(name)").eq("status", "aktiv").gte("notice_deadline", today).lte("notice_deadline", addDays(today, 90)).order("notice_deadline").limit(5),
    ]);
    const rs = (req.data ?? []).filter((r) => r.status !== "nicht_relevant");
    fin = {
      month: (m1.data ?? {}) as Record<string, number>,
      prev: (m0.data ?? {}) as Record<string, number>,
      docAvg: rs.length ? Math.round((rs.filter((r) => r.status === "vollstaendig").length / rs.length) * 100) : 0,
      deadlines: (dl.data ?? []) as unknown as NonNullable<typeof fin>["deadlines"],
    };
  }

  const first = s.fullName.split(" ")[0];
  const hour = Number(new Intl.DateTimeFormat("de-CH", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Zurich" }).format(new Date()));
  const greet = hour < 11 ? "Guten Morgen" : hour < 17 ? "Guten Tag" : "Guten Abend";
  const myTickets = (myList.data ?? []) as unknown as { id: string; number: number; subject: string; status: string; priority: string; due_at: string | null; customers: { name: string } | null }[];

  return (
    <>
      <PageHeader title={`${greet}, ${first}`} description={fmtLongDate(new Date())} />

      {canTickets && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
          <Kpi href="/tickets?zustaendig=ich" label="Meine offenen Tickets" value={mine.count ?? 0} icon={Timer} hint="mir zugewiesen" />
          <Kpi href="/tickets?zustaendig=keiner" label="Nicht zugewiesen" value={unassigned.count ?? 0} icon={UserX} hint="warten auf Übernahme" tone={(unassigned.count ?? 0) > 0 ? "amber" : undefined} />
          <Kpi href="/tickets?sla=ueberschritten" label="SLA überschritten" value={overdue.count ?? 0} icon={AlertTriangle} hint="Lösungszeit verpasst" tone={(overdue.count ?? 0) > 0 ? "red" : undefined} />
          <Kpi href="/tickets?wiedervorlage=faellig" label="Wiedervorlagen" value={followups.count ?? 0} icon={AlarmClock} hint="heute fällig" />
          <Kpi href="/zeiterfassung" label="Heute erfasst" value={fmtHours(todayMin)} icon={Clock3} hint={`Woche ${fmtHours(weekMin)} von ${fmtHours(target)}`} />
          {inbox ? (
            <Kpi href="/tickets/zuordnung" label="E-Mails zuordnen" value={inbox.count ?? 0} icon={Inbox} hint="unbekannte Absender" tone={(inbox.count ?? 0) > 0 ? "amber" : undefined} />
          ) : (
            <Kpi href="/wartungen" label="Wartungen (21 Tage)" value={maint.data?.length ?? 0} icon={Wrench} hint="anstehend" />
          )}
        </div>
      )}

      {fin && (
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi href="/auswertungen" label="Leistungswert laufender Monat" value={fmtChf(fin.month.total_chf)} icon={ArrowUpRight} hint={`Vormonat ${fmtChf(fin.prev.total_chf)}`} />
          <Kpi href="/verrechnung" label="Noch nicht verrechnet" value={fmtChf(fin.month.uninvoiced_chf)} icon={FileWarning} hint="laufender Monat, verrechenbar" />
          <Kpi
            href="/auswertungen"
            label="Verrechenbarkeit"
            value={`${Math.round(((fin.month.billable_minutes ?? 0) / Math.max(1, (fin.month.billable_minutes ?? 0) + (fin.month.nonbillable_minutes ?? 0))) * 100)} %`}
            icon={Clock3}
            hint={`${fmtHours(fin.month.billable_minutes)} verrechenbar`}
          />
          <Kpi href="/dokumentation" label="Dokumentation vollständig" value={`${fin.docAvg} %`} icon={FileWarning} hint="Pflichtdokumente aller Kunden" />
        </div>
      )}

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Meine Tickets" description="Nach Priorität und letzter Änderung" actions={<Link href="/tickets?zustaendig=ich" className="text-xs font-medium text-brand hover:underline">Alle anzeigen</Link>} />
          {myTickets.length === 0 ? (
            <EmptyState title="Keine offenen Tickets" description="Ihnen sind aktuell keine offenen Tickets zugewiesen." />
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH className="w-28">Ticket</TH>
                  <TH>Betreff</TH>
                  <TH className="hidden md:table-cell">Kunde</TH>
                  <TH>Status</TH>
                  <TH className="hidden lg:table-cell">Priorität</TH>
                </TR>
              </THead>
              <TBody>
                {myTickets.map((t) => (
                  <TR key={t.id} className="relative">
                    <TD className="font-medium tabular text-muted">
                      <Link href={`/tickets/${t.number}`} className="after:absolute after:inset-0">
                        ARCA-{t.number}
                      </Link>
                    </TD>
                    <TD className="max-w-0">
                      <p className="truncate text-fg">{t.subject}</p>
                      <SlaHint dueAt={t.due_at} status={t.status} />
                    </TD>
                    <TD className="hidden truncate text-muted md:table-cell">{t.customers?.name}</TD>
                    <TD>
                      <StatusBadge status={t.status} />
                    </TD>
                    <TD className="hidden lg:table-cell">
                      <PriorityLabel priority={t.priority} />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>

        <Card>
          <CardHeader title="Offene Tickets nach Status" description="Alle Kunden, auf die Sie Zugriff haben" />
          <CardBody>{donut.length ? <Donut data={donut} /> : <EmptyState title="Keine offenen Tickets" />}</CardBody>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader title="Mein Aufwand der letzten 7 Tage" description={`Diese Woche ${fmtHours(weekMin)} von ${fmtHours(target)} Soll`} actions={<Link href="/zeiterfassung" className="text-xs font-medium text-brand hover:underline">Zeiterfassung</Link>} />
          <CardBody>
            <SimpleBars data={chart} xKey="tag" unit="h" stacked bars={[{ key: "verrechenbar", label: "Verrechenbar", color: "var(--chart-1)" }, { key: "intern", label: "Nicht verrechenbar", color: "var(--border-strong)" }]} />
            <Progress value={(weekMin / Math.max(1, target)) * 100} className="mt-3" />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Nächste Wartungen" actions={<Link href="/wartungen" className="text-xs font-medium text-brand hover:underline">Alle</Link>} />
          {(maint.data ?? []).length === 0 ? (
            <EmptyState title="Keine Wartungen in den nächsten 21 Tagen" />
          ) : (
            <ul className="divide-y divide-border">
              {(maint.data as unknown as { id: string; title: string; next_due: string; customers: { name: string } | null }[]).map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{m.title}</p>
                    <p className="truncate text-xs text-subtle">{m.customers?.name}</p>
                  </div>
                  <Badge tone={m.next_due <= today ? "amber" : "gray"}>{fmtDate(m.next_due)}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {fin && fin.deadlines.length > 0 && (
          <Card className="xl:col-span-3">
            <CardHeader title="Kündigungsfristen in den nächsten 90 Tagen" actions={<Link href="/vertraege" className="text-xs font-medium text-brand hover:underline">Verträge</Link>} />
            <ul className="divide-y divide-border">
              {fin.deadlines.map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <Link href={`/vertraege?id=${c.id}`} className="min-w-0 flex-1 truncate hover:text-brand">
                    {c.title}
                  </Link>
                  <span className="hidden text-muted sm:inline">{c.customers?.name}</span>
                  <Badge tone="amber">Frist {fmtDate(c.notice_deadline)}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
