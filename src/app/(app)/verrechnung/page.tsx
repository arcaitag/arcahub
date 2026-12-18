import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { listInvoices, unbilledByCustomer } from "@/lib/data/billing";
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CreateDraftButton } from "@/components/billing/create-draft";
import { INVOICE_STATUS } from "@/lib/labels";
import { fmtChf, fmtDate, fmtMinutes } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Verrechnung" };
const TABS = [{ v: "offen", l: "Nicht verrechnet" }, { v: "entwurf", l: "Entwürfe" }, { v: "freigegeben", l: "Freigegeben" }, { v: "verrechnet", l: "Verrechnet" }, { v: "alle", l: "Alle Rapporte" }];

export default async function Billing({ searchParams }: { searchParams: Promise<{ ansicht?: string }> }) {
  const s = await requireStaff("finance.billing");
  const tab = (await searchParams).ansicht ?? "offen";
  const withAmounts = s.permissions.has("finance.revenue.view");
  const [open, invoices] = await Promise.all([tab === "offen" ? unbilledByCustomer(withAmounts) : Promise.resolve([]), tab !== "offen" ? listInvoices(tab === "alle" ? undefined : tab) : Promise.resolve([])]);
  const totalOpen = open.reduce((a, r) => a + (r.amount ?? 0), 0);
  return (
    <>
      <PageHeader title="Verrechnung" description="Leistungsrapporte erstellen, prüfen, freigeben und verbuchen. Jeder Zeiteintrag kann nur einmal verrechnet werden."
        actions={<><Button asChild><a href="/api/verrechnung/export">Buchhaltungsexport (CSV)</a></Button><CreateDraftButton /></>} />
      <div className="mb-4 flex flex-wrap gap-1">
        {TABS.map((t) => <Link key={t.v} href={t.v === "offen" ? "/verrechnung" : `/verrechnung?ansicht=${t.v}`} className={cn("rounded-md px-2.5 py-1 text-sm", tab === t.v ? "bg-surface-3 font-medium" : "text-muted hover:text-fg")}>{t.l}</Link>)}
      </div>
      {tab === "offen" ? (
        <Card className="overflow-hidden">
          <div className="flex items-baseline justify-between border-b border-border px-4 py-3">
            <p className="text-sm font-semibold">{open.length} Kunden mit offenen Leistungen</p>
            {withAmounts && <p className="text-sm tabular text-muted">Total {fmtChf(totalOpen)} exkl. MWST</p>}
          </div>
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead className="bg-surface-2 text-left text-xs text-subtle"><tr><th className="px-4 py-2 font-medium">Kunde</th><th className="px-4 py-2 font-medium">Zeitraum</th><th className="px-4 py-2 text-right font-medium">Einträge</th><th className="px-4 py-2 text-right font-medium">Zeit</th>{withAmounts && <th className="px-4 py-2 text-right font-medium">Betrag</th>}<th className="w-44 px-4 py-2" /></tr></thead>
            <tbody className="divide-y divide-border">
              {open.map((r) => (
                <tr key={r.customer_id}>
                  <td className="px-4 py-2.5"><Link href={`/kunden/${r.customer_id}/zeiterfassung`} className="font-medium hover:text-brand">{r.customer_name}</Link></td>
                  <td className="px-4 py-2.5 text-muted">{fmtDate(r.oldest)} – {fmtDate(r.newest)}</td>
                  <td className="px-4 py-2.5 text-right tabular text-muted">{r.entries}</td>
                  <td className="px-4 py-2.5 text-right tabular">{fmtMinutes(r.minutes)}</td>
                  {withAmounts && <td className="px-4 py-2.5 text-right tabular font-medium">{fmtChf(r.amount)}</td>}
                  <td className="px-4 py-2.5 text-right"><CreateDraftButton customerId={r.customer_id} from={r.oldest} to={r.newest} label="Rapport" size="sm" /></td>
                </tr>
              ))}
              {!open.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-subtle">Alle Leistungen sind verrechnet.</td></tr>}
            </tbody>
          </table></div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead className="bg-surface-2 text-left text-xs text-subtle"><tr><th className="px-4 py-2 font-medium">Rapport</th><th className="px-4 py-2 font-medium">Kunde</th><th className="px-4 py-2 font-medium">Zeitraum</th><th className="px-4 py-2 text-right font-medium">Zeit</th><th className="px-4 py-2 text-right font-medium">Total</th><th className="px-4 py-2 font-medium">Status</th></tr></thead>
            <tbody className="divide-y divide-border">
              {invoices.map((i) => (
                <tr key={i.id} className="hover:bg-surface-2">
                  <td className="px-4 py-2.5"><Link href={`/verrechnung/${i.id}`} className="font-mono text-xs font-medium hover:text-brand">{i.number}</Link></td>
                  <td className="px-4 py-2.5">{i.customer_name}</td>
                  <td className="px-4 py-2.5 text-muted">{fmtDate(i.period_start)} – {fmtDate(i.period_end)}</td>
                  <td className="px-4 py-2.5 text-right tabular text-muted">{fmtMinutes(i.total_minutes)}</td>
                  <td className="px-4 py-2.5 text-right tabular font-medium">{fmtChf(i.total_chf)}</td>
                  <td className="px-4 py-2.5"><Badge tone={INVOICE_STATUS[i.status]?.tone} dot>{INVOICE_STATUS[i.status]?.label}</Badge>{i.released_to_customer && <Badge tone="green" className="ml-1">im Portal</Badge>}</td>
                </tr>
              ))}
              {!invoices.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-subtle">Keine Rapporte</td></tr>}
            </tbody>
          </table></div>
        </Card>
      )}
    </>
  );
}
