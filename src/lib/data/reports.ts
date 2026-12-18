import "server-only";
import { createClient } from "@/lib/supabase/server";
import { addDays, monthEnd, monthStart, todayCH } from "@/lib/format";

export type TimeReport = {
  total_minutes: number; billable_minutes: number; travel_minutes: number; entries: number;
  by_month: { month: string; billable: number | null; internal: number | null }[];
  by_customer: { id: string; name: string; minutes: number; billable: number; open: number }[];
  by_user: { id: string; name: string; minutes: number; billable: number }[];
  by_category: { name: string; minutes: number }[];
};
export type TicketReport = {
  created: number; resolved: number; open_now: number; avg_resolution_hours: number | null;
  sla_response_ok: number; sla_response_total: number; sla_resolution_ok: number; sla_resolution_total: number;
  by_priority: Record<string, number>; by_category: { name: string; n: number }[];
};
export type RevenueReport = { total: number; open: number; invoiced: number; by_month: { month: string; amount: number }[]; by_customer: Record<string, number> };

export const PERIODS = [
  { v: "monat", l: "Dieser Monat" }, { v: "vormonat", l: "Letzter Monat" }, { v: "quartal", l: "Dieses Quartal" },
  { v: "jahr", l: "Dieses Jahr" }, { v: "12m", l: "Letzte 12 Monate" }, { v: "frei", l: "Frei wählen" },
];

const isoDate = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

/** Zeitraum aus URL-Parametern ermitteln (Europe/Zurich). */
export function resolvePeriod(p: { zeitraum?: string; von?: string; bis?: string }) {
  const today = todayCH();
  const y = today.slice(0, 4);
  switch (p.zeitraum ?? "monat") {
    case "vormonat": { const last = addDays(monthStart(today), -1); return { from: monthStart(last), to: last, key: "vormonat" }; }
    case "quartal": { const q = Math.floor((Number(today.slice(5, 7)) - 1) / 3) * 3 + 1; const from = `${y}-${String(q).padStart(2, "0")}-01`; return { from, to: monthEnd(`${y}-${String(q + 2).padStart(2, "0")}-01`), key: "quartal" }; }
    case "jahr": return { from: `${y}-01-01`, to: `${y}-12-31`, key: "jahr" };
    case "12m": { const from = monthStart(today); const d = new Date(from + "T12:00:00Z"); d.setUTCMonth(d.getUTCMonth() - 11); return { from: d.toISOString().slice(0, 10), to: monthEnd(today), key: "12m" }; }
    case "frei": { const from = isoDate(p.von) ?? monthStart(today); const to = isoDate(p.bis) ?? monthEnd(today); return from <= to ? { from, to, key: "frei" } : { from: to, to: from, key: "frei" }; }
    default: return { from: monthStart(today), to: monthEnd(today), key: "monat" };
  }
}

export async function loadReports(from: string, to: string, customer: string | null, withRevenue: boolean) {
  const supabase = await createClient();
  const args = { p_from: from, p_to: to, p_customer: customer };
  const [t, k, r] = await Promise.all([
    supabase.rpc("report_time", args),
    supabase.rpc("report_tickets", args),
    withRevenue ? supabase.rpc("report_revenue", args) : Promise.resolve({ data: null, error: null }),
  ]);
  if (t.error || k.error) throw new Error(t.error?.message ?? k.error?.message);
  return { time: t.data as TimeReport, tickets: k.data as TicketReport, revenue: (r.data ?? null) as RevenueReport | null };
}
