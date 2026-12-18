import { type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { loadReports, resolvePeriod } from "@/lib/data/reports";
import { createClient } from "@/lib/supabase/server";
import { csvResponse, toCsv } from "@/lib/server/csv";

/** Auswertung pro Kunde und Mitarbeitenden als CSV. Beträge nur mit finance.reports und finance.revenue.view. */
export async function GET(req: NextRequest) {
  const s = await getSession();
  if (!s || s.kind !== "staff" || !s.isActive || !s.mfaOk || !(s.permissions.has("reports.view") || s.permissions.has("finance.reports"))) return new Response("Keine Berechtigung", { status: 403 });
  const sp = Object.fromEntries(req.nextUrl.searchParams);
  const period = resolvePeriod(sp);
  const customer = sp.kunde && /^[0-9a-f-]{36}$/i.test(sp.kunde) ? sp.kunde : null;
  const withAmounts = sp.betraege !== "nein" && s.permissions.has("finance.reports") && s.permissions.has("finance.revenue.view");
  const { time, revenue } = await loadReports(period.from, period.to, customer, withAmounts);
  const h = (m: number) => (m / 60).toFixed(2);
  const rows: unknown[][] = [
    ...time.by_customer.map((c) => ["Kunde", c.name, h(c.minutes), h(c.billable), h(c.open), ...(withAmounts ? [(revenue?.by_customer[c.id] ?? 0).toFixed(2)] : [])]),
    ...time.by_user.map((u) => ["Mitarbeitende", u.name, h(u.minutes), h(u.billable), "", ...(withAmounts ? [""] : [])]),
    ...time.by_category.map((c) => ["Leistungsart", c.name, h(c.minutes), "", "", ...(withAmounts ? [""] : [])]),
  ];
  const supabase = await createClient();
  await supabase.rpc("log_export", { p_kind: withAmounts ? "auswertung_csv" : "auswertung_csv_ohne_betraege", p_count: rows.length, p_filter: { from: period.from, to: period.to, customer }, p_financial: withAmounts });
  return csvResponse(`auswertung-${period.from}-${period.to}${withAmounts ? "" : "-ohne-betraege"}.csv`,
    toCsv(["Bereich", "Name", "Stunden total", "Stunden verrechenbar", "Stunden offen", ...(withAmounts ? ["Leistungswert CHF exkl. MWST"] : [])], rows));
}
