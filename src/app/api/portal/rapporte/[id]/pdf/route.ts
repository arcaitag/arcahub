import { getSession } from "@/lib/auth";
import { portalReport } from "@/lib/data/portal";
import { renderInvoicePdf } from "@/lib/server/invoice-pdf";

/** Rapport-PDF für das Kundenportal. Inhalt und Beträge kommen ausschliesslich aus portal_report (freigegeben, eigener Kunde). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s || s.kind !== "customer" || !s.isActive || !s.mfaOk) return new Response("Keine Berechtigung", { status: 403 });
  const r = await portalReport((await params).id);
  if (!r) return new Response("Nicht gefunden", { status: 404 });
  const withAmounts = r.with_amounts === true;
  const data = {
    invoice: { ...r, customers: r.customer, creator: null, approver: null } as never,
    lines: r.lines as never,
    corrections: [],
    settings: null,
  };
  const buf = await renderInvoicePdf(data, withAmounts);
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${String(r.number).replace(/[^A-Za-z0-9-]/g, "")}.pdf"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
