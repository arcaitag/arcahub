import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getInvoice } from "@/lib/data/billing";
import { invoiceGroups, invoiceTotals } from "@/lib/server/invoice-pdf";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DescList, Notice } from "@/components/ui/misc";
import { InvoiceActions, NotesEditor, ReleasePanel, RemoveLineButton } from "@/components/billing/invoice-actions";
import { INVOICE_STATUS } from "@/lib/labels";
import { fmtChf, fmtDate, fmtDateTime, fmtMinutes } from "@/lib/format";

export const metadata = { title: "Leistungsrapport" };
const GROUP: Record<string, string> = { ticket: "nach Ticket", projekt: "nach Projekt", kategorie: "nach Kategorie", keine: "ohne Gruppierung" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("finance.billing");
  const data = await getInvoice((await params).id);
  if (!data) notFound();
  const { invoice: inv, lines, corrections } = data;
  const draft = inv.status === "entwurf";
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/verrechnung", label: "Verrechnung" }, { label: inv.number }]}
        title={`Leistungsrapport ${inv.number}`}
        meta={<>
          <Badge tone={INVOICE_STATUS[inv.status]?.tone} dot>{INVOICE_STATUS[inv.status]?.label}</Badge>
          {inv.released_to_customer && <Badge tone="green">im Portal</Badge>}
          <span className="text-xs text-subtle">{inv.customers && <Link href={`/kunden/${inv.customers.id}`} className="hover:text-brand">{inv.customers.name}</Link>} · {fmtDate(inv.period_start)} – {fmtDate(inv.period_end)}</span>
        </>}
        actions={<InvoiceActions id={inv.id} status={inv.status} />}
      />
      {draft && <Notice tone="blue" className="mb-5" title="Entwurf">Positionen prüfen und bei Bedarf entfernen. Nach der Freigabe sind nur noch Korrekturen möglich.</Notice>}
      {inv.status === "storniert" && <Notice tone="red" className="mb-5" title="Storniert">Die Zeiteinträge dieses Rapports wurden wieder freigegeben.</Notice>}
      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <Card className="overflow-hidden">
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead className="bg-surface-2 text-left text-xs text-subtle"><tr><th className="w-24 px-4 py-2 font-medium">Datum</th><th className="px-4 py-2 font-medium">Leistung</th><th className="px-4 py-2 font-medium">Mitarbeitende</th><th className="px-4 py-2 text-right font-medium">Zeit</th><th className="px-4 py-2 text-right font-medium">Ansatz</th><th className="px-4 py-2 text-right font-medium">Betrag</th>{draft && <th className="w-10" />}</tr></thead>
              {invoiceGroups(lines).map(([g, ls]) => (
                <tbody key={g} className="divide-y divide-border border-t border-border">
                  <tr className="bg-surface-2/60"><td colSpan={draft ? 7 : 6} className="px-4 py-1.5 text-xs font-semibold">{g}</td></tr>
                  {ls.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-2 tabular text-muted">{l.entry_date ? fmtDate(l.entry_date) : ""}</td>
                      <td className="px-4 py-2">{l.description}</td>
                      <td className="px-4 py-2 text-muted">{l.employee_name}</td>
                      <td className="px-4 py-2 text-right tabular">{l.billed_minutes ? fmtMinutes(l.billed_minutes) : ""}{l.billed_minutes !== l.minutes && l.minutes ? <span className="block whitespace-nowrap text-[11px] text-subtle">erfasst {fmtMinutes(l.minutes)}</span> : null}</td>
                      <td className="px-4 py-2 text-right tabular text-muted">{Number(l.rate_chf) ? fmtChf(l.rate_chf) : ""}</td>
                      <td className="px-4 py-2 text-right tabular font-medium">{fmtChf(l.amount_chf)}</td>
                      {draft && <td className="px-2">{l.line_type === "zeit" && <RemoveLineButton invoiceId={inv.id} lineId={l.id} />}</td>}
                    </tr>
                  ))}
                </tbody>
              ))}
              {!lines.length && <tbody><tr><td colSpan={7} className="px-4 py-10 text-center text-subtle">Keine Positionen</td></tr></tbody>}
            </table></div>
            <div className="ml-auto w-full max-w-xs space-y-1 border-t border-border px-4 py-3 text-sm">
              <div className="flex justify-between text-muted"><span>Total Zeit</span><span className="tabular">{fmtMinutes(inv.total_minutes)}</span></div>
              {invoiceTotals(inv).map(([k, v]) => <div key={k} className="flex justify-between text-muted"><span>{k}</span><span className="tabular">{fmtChf(v)}</span></div>)}
              <div className="flex justify-between text-muted"><span>MWST {String(inv.vat_rate).replace(".", ",")} %</span><span className="tabular">{fmtChf(inv.vat_chf)}</span></div>
              <div className="flex justify-between border-t border-border pt-1.5 font-semibold"><span>Total inkl. MWST</span><span className="tabular">{fmtChf(inv.total_chf)}</span></div>
            </div>
          </Card>
          {corrections.length > 0 && (
            <Card>
              <CardHeader title="Korrekturen" description="Protokoll aller manuellen Anpassungen" />
              <ul className="divide-y divide-border text-sm">
                {corrections.map((c) => <li key={c.id} className="flex items-baseline justify-between gap-4 px-4 py-2.5"><span>{c.reason}<span className="block text-xs text-subtle">{c.profiles?.full_name} · {fmtDateTime(c.created_at)}</span></span><span className="tabular font-medium">{fmtChf(c.amount_chf)}</span></li>)}
              </ul>
            </Card>
          )}
        </div>
        <div className="space-y-5">
          <Card><CardHeader title="Details" /><CardBody><DescList items={[
            { label: "Kunde", value: inv.customers?.name ?? "–" },
            { label: "Gruppierung", value: GROUP[inv.group_by] ?? inv.group_by },
            { label: "Rundung", value: `${inv.rounding_minutes} Min. (${inv.rounding_mode})` },
            { label: "Erstellt", value: `${fmtDateTime(inv.created_at)}${inv.creator ? ` · ${inv.creator.full_name}` : ""}` },
            { label: "Freigegeben", value: inv.approved_at ? `${fmtDateTime(inv.approved_at)}${inv.approver ? ` · ${inv.approver.full_name}` : ""}` : "–" },
            { label: "Verbucht", value: inv.booked_at ? fmtDateTime(inv.booked_at) : "–" },
          ]} /></CardBody></Card>
          <Card><CardHeader title="Kundenportal" /><CardBody><ReleasePanel id={inv.id} released={inv.released_to_customer} withAmounts={inv.released_with_amounts} canRelease={inv.status === "freigegeben" || inv.status === "verrechnet"} /></CardBody></Card>
          <Card><CardHeader title="Bemerkung" /><CardBody><NotesEditor id={inv.id} notes={inv.notes ?? ""} editable={inv.status !== "storniert"} /></CardBody></Card>
        </div>
      </div>
    </>
  );
}
