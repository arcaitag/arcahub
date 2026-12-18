import ExcelJS from "exceljs";
import { type NextRequest } from "next/server";
import { getInvoice } from "@/lib/data/billing";
import { invoiceTotals } from "@/lib/server/invoice-pdf";
import { createClient } from "@/lib/supabase/server";
import { billingSession, fileHeaders, forbidden } from "../../guard";

/** Verhindert Formel-Injection: Texte, die wie Formeln beginnen, werden entschärft. */
const safe = (v: string | null | undefined) => { const s = v ?? ""; return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; };

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await billingSession())) return forbidden();
  const data = await getInvoice((await params).id);
  if (!data) return new Response("Nicht gefunden", { status: 404 });
  const withAmounts = req.nextUrl.searchParams.get("betraege") !== "nein";
  const { invoice: inv } = data;
  const wb = new ExcelJS.Workbook();
  wb.creator = "ARCA Hub";
  const ws = wb.addWorksheet(inv.number);
  ws.columns = [
    { header: "Datum", key: "date", width: 12, style: { numFmt: "dd.mm.yyyy" } },
    { header: "Gruppe", key: "group", width: 28 },
    { header: "Leistung", key: "desc", width: 60 },
    { header: "Mitarbeitende", key: "who", width: 22 },
    { header: "Minuten", key: "min", width: 10 },
    { header: "Stunden", key: "h", width: 10, style: { numFmt: "0.00" } },
    ...(withAmounts ? [{ header: "Ansatz CHF", key: "rate", width: 12, style: { numFmt: "#,##0.00" } }, { header: "Betrag CHF", key: "amt", width: 14, style: { numFmt: "#,##0.00" } }] : []),
  ];
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  for (const l of data.lines) {
    if (!withAmounts && l.line_type !== "zeit") continue;
    ws.addRow({ date: l.entry_date ? new Date(l.entry_date + "T00:00:00Z") : null, group: safe(l.group_label ?? l.line_type), desc: safe(l.description), who: safe(l.employee_name), min: l.billed_minutes, h: Math.round((l.billed_minutes / 60) * 100) / 100, rate: Number(l.rate_chf), amt: Number(l.amount_chf) });
  }
  ws.addRow({});
  ws.addRow({ desc: "Total Zeit", min: inv.total_minutes, h: Math.round((inv.total_minutes / 60) * 100) / 100 }).font = { bold: true };
  if (withAmounts) {
    for (const [k, v] of invoiceTotals(inv)) ws.addRow({ desc: k, amt: v });
    ws.addRow({ desc: `MWST ${inv.vat_rate} %`, amt: Number(inv.vat_chf) });
    ws.addRow({ desc: "Total inkl. MWST", amt: Number(inv.total_chf) }).font = { bold: true };
  }
  const supabase = await createClient();
  await supabase.rpc("log_export", { p_kind: withAmounts ? "rapport_xlsx" : "rapport_xlsx_ohne_betraege", p_count: data.lines.length, p_filter: { invoice: inv.number }, p_financial: withAmounts });
  const buf = await wb.xlsx.writeBuffer();
  return new Response(new Uint8Array(buf as ArrayBuffer), { headers: fileHeaders("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", `${inv.number}${withAmounts ? "" : "-ohne-betraege"}.xlsx`) });
}
