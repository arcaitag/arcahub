import { type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { csvResponse, toCsv } from "@/lib/server/csv";
import { fmtDate } from "@/lib/format";
import { billingSession, forbidden } from "../guard";

/**
 * Buchhaltungsschnittstelle (vorbereitet): exportiert verrechnete bzw. freigegebene Rapporte als CSV
 * mit Netto, MWST und Brutto. Eine direkte Anbindung an ein Buchhaltungssystem ist noch nicht aktiv.
 */
export async function GET(req: NextRequest) {
  if (!(await billingSession())) return forbidden();
  const sp = req.nextUrl.searchParams;
  const status = sp.get("status") === "freigegeben" ? ["freigegeben"] : sp.get("status") === "alle" ? ["freigegeben", "verrechnet"] : ["verrechnet"];
  const from = /^\d{4}-\d{2}-\d{2}$/.test(sp.get("von") ?? "") ? sp.get("von")! : null;
  const to = /^\d{4}-\d{2}-\d{2}$/.test(sp.get("bis") ?? "") ? sp.get("bis")! : null;
  const supabase = await createClient();
  let q = supabase.from("invoices").select("number, status, period_start, period_end, subtotal_chf, flat_fee_chf, expenses_chf, travel_chf, vat_rate, vat_chf, total_chf, total_minutes, approved_at, booked_at, export_reference, customers(number, name)").in("status", status).order("number");
  if (from) q = q.gte("period_end", from);
  if (to) q = q.lte("period_start", to);
  const { data } = await q.limit(5000);
  const rows = (data ?? []) as unknown as { number: string; status: string; period_start: string; period_end: string; subtotal_chf: number; flat_fee_chf: number; expenses_chf: number; travel_chf: number; vat_rate: number; vat_chf: number; total_chf: number; total_minutes: number; approved_at: string | null; booked_at: string | null; export_reference: string | null; customers: { number: string; name: string } | null }[];
  await supabase.rpc("log_export", { p_kind: "buchhaltung_csv", p_count: rows.length, p_filter: { status, from, to }, p_financial: true });
  const n = (v: number) => Number(v).toFixed(2);
  return csvResponse(`buchhaltung-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(
    ["Rapport", "Status", "Kundennummer", "Kunde", "Periode von", "Periode bis", "Stunden", "Leistungen CHF", "Pauschalen CHF", "Spesen CHF", "Reisekosten CHF", "Netto CHF", "MWST %", "MWST CHF", "Brutto CHF", "Freigegeben am", "Verbucht am", "Referenz Buchhaltung"],
    rows.map((r) => [r.number, r.status, r.customers?.number, r.customers?.name, fmtDate(r.period_start), fmtDate(r.period_end), (r.total_minutes / 60).toFixed(2), n(r.subtotal_chf), n(r.flat_fee_chf), n(r.expenses_chf), n(r.travel_chf), n(Number(r.total_chf) - Number(r.vat_chf)), n(r.vat_rate), n(r.vat_chf), n(r.total_chf), r.approved_at ? fmtDate(r.approved_at) : "", r.booked_at ? fmtDate(r.booked_at) : "", r.export_reference]),
  ));
}
