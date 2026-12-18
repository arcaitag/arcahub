import Link from "next/link";
import { Download } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { loadReports, PERIODS, resolvePeriod } from "@/lib/data/reports";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Progress, EmptyState } from "@/components/ui/misc";
import { SimpleBars } from "@/components/charts";
import { PRIORITY, PRIORITY_ORDER } from "@/lib/labels";
import { fmtChf, fmtDate, fmtMinutes } from "@/lib/format";

export const metadata = { title: "Auswertungen" };
const MONTHS = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
const mLabel = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);

function Kpi({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return <Card><CardBody><p className="text-xs text-subtle">{label}</p><p className="mt-1 text-xl font-semibold tabular">{value}</p>{hint && <p className="mt-1 text-xs text-subtle">{hint}</p>}</CardBody></Card>;
}

export default async function Reports({ searchParams }: { searchParams: Promise<{ zeitraum?: string; von?: string; bis?: string; kunde?: string }> }) {
  const s = await requireStaff(["reports.view", "finance.reports"]);
  const sp = await searchParams;
  const period = resolvePeriod(sp);
  const customer = sp.kunde && /^[0-9a-f-]{36}$/i.test(sp.kunde) ? sp.kunde : null;
  const withRevenue = s.permissions.has("finance.reports") && s.permissions.has("finance.revenue.view");
  const supabase = await createClient();
  const [{ time, tickets, revenue }, { data: customers }] = await Promise.all([
    loadReports(period.from, period.to, customer, withRevenue),
    supabase.from("customers").select("id, name").is("archived_at", null).order("name"),
  ]);
  const qs = new URLSearchParams({ zeitraum: period.key, von: period.from, bis: period.to, ...(customer ? { kunde: customer } : {}) }).toString();
  const months = time.by_month.map((m) => ({ monat: mLabel(m.month), verrechenbar: Math.round(((m.billable ?? 0) / 60) * 10) / 10, intern: Math.round(((m.internal ?? 0) / 60) * 10) / 10 }));
  const revMonths = revenue?.by_month.map((m) => ({ monat: mLabel(m.month), umsatz: Math.round(m.amount) })) ?? [];
  const maxCat = Math.max(1, ...time.by_category.map((c) => c.minutes));
  const respPct = pct(tickets.sla_response_ok, tickets.sla_response_total);
  const resoPct = pct(tickets.sla_resolution_ok, tickets.sla_resolution_total);

  return (
    <>
      <PageHeader title="Auswertungen" description={`${fmtDate(period.from)} bis ${fmtDate(period.to)}${withRevenue ? "" : " · ohne Beträge"}`}
        actions={<>
          <Button asChild variant="secondary"><a href={`/api/auswertungen/export?${qs}&betraege=nein`}><Download /> CSV ohne Beträge</a></Button>
          {withRevenue && <Button asChild variant="secondary"><a href={`/api/auswertungen/export?${qs}`}><Download /> CSV mit Beträgen</a></Button>}
        </>} />
      <form className="mb-5 flex flex-wrap items-end gap-2" method="get">
        <label className="flex flex-col text-xs text-subtle">Zeitraum<Select name="zeitraum" defaultValue={period.key} className="mt-1 w-44">{PERIODS.map((p) => <option key={p.v} value={p.v}>{p.l}</option>)}</Select></label>
        <label className="flex flex-col text-xs text-subtle">Von<Input type="date" name="von" defaultValue={period.from} className="mt-1 w-40" /></label>
        <label className="flex flex-col text-xs text-subtle">Bis<Input type="date" name="bis" defaultValue={period.to} className="mt-1 w-40" /></label>
        <label className="flex flex-col text-xs text-subtle">Kunde<Select name="kunde" defaultValue={customer ?? ""} className="mt-1 w-56"><option value="">Alle Kunden</option>{(customers ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></label>
        <Button type="submit">Anzeigen</Button>
        <p className="basis-full text-xs text-subtle">Von und Bis gelten, wenn «Frei wählen» gesetzt ist.</p>
      </form>

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Erfasste Zeit" value={fmtMinutes(time.total_minutes)} hint={`${time.entries} Einträge · Reise ${fmtMinutes(time.travel_minutes)}`} />
        <Kpi label="Verrechenbar" value={`${pct(time.billable_minutes, time.total_minutes) ?? 0} %`} hint={fmtMinutes(time.billable_minutes)} />
        {revenue ? <>
          <Kpi label="Leistungswert (exkl. MWST)" value={fmtChf(revenue.total)} hint={`davon noch offen ${fmtChf(revenue.open)}`} />
          <Kpi label="Rapportiert (exkl. MWST)" value={fmtChf(revenue.invoiced)} hint="freigegebene und verbuchte Rapporte" />
        </> : <>
          <Kpi label="Tickets eröffnet / gelöst" value={`${tickets.created} / ${tickets.resolved}`} hint={`${tickets.open_now} aktuell offen`} />
          <Kpi label="Ø Lösungszeit" value={tickets.avg_resolution_hours != null ? `${String(tickets.avg_resolution_hours).replace(".", ",")} h` : "–"} hint="gelöste Tickets im Zeitraum" />
        </>}
      </div>

      <div className="mb-5 grid gap-5 xl:grid-cols-2">
        <Card><CardHeader title="Stunden pro Monat" /><CardBody>{months.length ? <SimpleBars data={months} xKey="monat" unit="h" stacked bars={[{ key: "verrechenbar", label: "Verrechenbar", color: "var(--chart-1)" }, { key: "intern", label: "Nicht verrechenbar", color: "var(--border-strong)" }]} /> : <EmptyState title="Keine Zeiteinträge" />}</CardBody></Card>
        {revenue ? (
          <Card><CardHeader title="Leistungswert pro Monat" description="CHF exkl. MWST, inkl. Reise und Spesen" /><CardBody>{revMonths.length ? <SimpleBars data={revMonths} xKey="monat" unit="CHF" bars={[{ key: "umsatz", label: "Leistungswert", color: "var(--chart-2)" }]} /> : <EmptyState title="Keine Beträge" />}</CardBody></Card>
        ) : (
          <Card><CardHeader title="Zeit nach Leistungsart" /><CardBody className="space-y-3">{time.by_category.map((c) => <div key={c.name}><div className="mb-1 flex justify-between text-sm"><span>{c.name}</span><span className="tabular text-muted">{fmtMinutes(c.minutes)}</span></div><Progress value={(c.minutes / maxCat) * 100} /></div>)}{!time.by_category.length && <EmptyState title="Keine Daten" />}</CardBody></Card>
        )}
      </div>

      <Card className="mb-5 overflow-hidden">
        <CardHeader title="Kunden" description="Erfasste Zeit pro Kunde im Zeitraum" />
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-surface-2 text-left text-xs text-subtle"><tr><th className="px-4 py-2 font-medium">Kunde</th><th className="px-4 py-2 text-right font-medium">Total</th><th className="px-4 py-2 text-right font-medium">Verrechenbar</th><th className="px-4 py-2 text-right font-medium">Noch nicht verrechnet</th>{revenue && <th className="px-4 py-2 text-right font-medium">Leistungswert</th>}</tr></thead>
          <tbody className="divide-y divide-border">
            {time.by_customer.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-2"><Link href={`/kunden/${c.id}/zeiterfassung`} className="hover:text-brand">{c.name}</Link></td>
                <td className="px-4 py-2 text-right tabular">{fmtMinutes(c.minutes)}</td>
                <td className="px-4 py-2 text-right tabular text-muted">{fmtMinutes(c.billable)}</td>
                <td className="px-4 py-2 text-right tabular text-muted">{c.open ? fmtMinutes(c.open) : "–"}</td>
                {revenue && <td className="px-4 py-2 text-right tabular font-medium">{fmtChf(revenue.by_customer[c.id] ?? 0)}</td>}
              </tr>
            ))}
            {!time.by_customer.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-subtle">Keine Daten</td></tr>}
          </tbody>
        </table></div>
      </Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader title="Mitarbeitende" />
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead className="bg-surface-2 text-left text-xs text-subtle"><tr><th className="px-4 py-2 font-medium">Name</th><th className="px-4 py-2 text-right font-medium">Total</th><th className="w-40 px-4 py-2 font-medium">Verrechenbar</th></tr></thead>
            <tbody className="divide-y divide-border">
              {time.by_user.map((u) => { const p = pct(u.billable, u.minutes) ?? 0; return (
                <tr key={u.id}><td className="px-4 py-2">{u.name}</td><td className="px-4 py-2 text-right tabular">{fmtMinutes(u.minutes)}</td><td className="px-4 py-2"><div className="flex items-center gap-2"><Progress value={p} className="flex-1" /><span className="w-9 text-right text-xs tabular text-muted">{p} %</span></div></td></tr>
              ); })}
            </tbody>
          </table></div>
        </Card>
        <Card>
          <CardHeader title="Tickets" description={`${tickets.created} eröffnet, ${tickets.resolved} gelöst, ${tickets.open_now} aktuell offen`} />
          <CardBody className="space-y-4">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><p className="text-xs text-subtle">SLA Reaktion eingehalten</p><p className="mt-0.5 font-semibold tabular">{respPct != null ? `${respPct} %` : "–"}</p><p className="text-xs text-subtle">{tickets.sla_response_ok} von {tickets.sla_response_total}</p></div>
              <div><p className="text-xs text-subtle">SLA Lösung eingehalten</p><p className="mt-0.5 font-semibold tabular">{resoPct != null ? `${resoPct} %` : "–"}</p><p className="text-xs text-subtle">{tickets.sla_resolution_ok} von {tickets.sla_resolution_total}</p></div>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">{PRIORITY_ORDER.map((p) => <span key={p} className="text-muted">{PRIORITY[p].label} <span className="font-medium tabular text-fg">{tickets.by_priority[p] ?? 0}</span></span>)}</div>
            <ul className="divide-y divide-border text-sm">{tickets.by_category.map((c) => <li key={c.name} className="flex justify-between py-1.5"><span>{c.name}</span><span className="tabular text-muted">{c.n}</span></li>)}</ul>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
