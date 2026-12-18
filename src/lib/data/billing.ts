import "server-only";
import { createClient } from "@/lib/supabase/server";

export type InvoiceRow = {
  id: string; number: string; customer_id: string; customer_name: string; period_start: string; period_end: string; status: string; group_by: string;
  total_chf: number; total_minutes: number; released_to_customer: boolean; released_with_amounts: boolean; created_at: string; approved_at: string | null; booked_at: string | null;
};

export async function listInvoices(status?: string) {
  const supabase = await createClient();
  let q = supabase.from("invoices").select("id, number, customer_id, period_start, period_end, status, group_by, total_chf, total_minutes, released_to_customer, released_with_amounts, created_at, approved_at, booked_at, customers(name)").order("created_at", { ascending: false }).limit(300);
  if (status) q = q.eq("status", status);
  const { data } = await q;
  return ((data ?? []) as unknown as (InvoiceRow & { customers: { name: string } | null })[]).map(({ customers, ...i }) => ({ ...i, customer_name: customers?.name ?? "" }));
}

/** Offene, verrechenbare Leistungen pro Kunde (nur für Verrechnungsberechtigte). */
export async function unbilledByCustomer(withAmounts: boolean) {
  const supabase = await createClient();
  const { data } = await supabase.from("time_entries").select("id, customer_id, entry_date, duration_minutes, expenses_chf, customers(name)").eq("billable", true).eq("billing_status", "offen").limit(10000);
  const rows = (data ?? []) as unknown as { id: string; customer_id: string; entry_date: string; duration_minutes: number; expenses_chf: number; customers: { name: string } | null }[];
  const amounts = new Map<string, number>();
  if (withAmounts && rows.length) {
    for (let i = 0; i < rows.length; i += 500) {
      const { data: a } = await supabase.from("time_entry_amounts").select("time_entry_id, amount_chf, travel_amount_chf").in("time_entry_id", rows.slice(i, i + 500).map((r) => r.id));
      for (const x of a ?? []) amounts.set(x.time_entry_id, Number(x.amount_chf) + Number(x.travel_amount_chf));
    }
  }
  const m = new Map<string, { customer_id: string; customer_name: string; minutes: number; entries: number; oldest: string; newest: string; amount: number | null }>();
  for (const r of rows) {
    const x = m.get(r.customer_id) ?? { customer_id: r.customer_id, customer_name: r.customers?.name ?? "", minutes: 0, entries: 0, oldest: r.entry_date, newest: r.entry_date, amount: withAmounts ? 0 : null };
    x.minutes += r.duration_minutes;
    x.entries++;
    if (r.entry_date < x.oldest) x.oldest = r.entry_date;
    if (r.entry_date > x.newest) x.newest = r.entry_date;
    if (x.amount !== null) x.amount += (amounts.get(r.id) ?? 0) + Number(r.expenses_chf);
    m.set(r.customer_id, x);
  }
  return [...m.values()].sort((a, b) => a.customer_name.localeCompare(b.customer_name, "de"));
}

export async function getInvoice(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data: inv } = await supabase.from("invoices").select("*, customers(id, name, number, street, postal_code, city), creator:profiles!invoices_created_by_fkey(full_name), approver:profiles!invoices_approved_by_fkey(full_name)").eq("id", id).maybeSingle();
  if (!inv) return null;
  const [lines, corrections, settings] = await Promise.all([
    supabase.from("invoice_lines").select("*").eq("invoice_id", id).order("sort"),
    supabase.from("invoice_corrections").select("*, profiles!invoice_corrections_created_by_fkey(full_name)").eq("invoice_id", id).order("created_at"),
    supabase.from("billing_settings").select("payment_terms_days, bank_iban").maybeSingle(),
  ]);
  return {
    invoice: inv as Record<string, unknown> & InvoiceRow & {
      vat_rate: number; rounding_minutes: number; rounding_mode: string; subtotal_chf: number; flat_fee_chf: number; expenses_chf: number; travel_chf: number; vat_chf: number; notes: string | null;
      export_reference: string | null; customers: { id: string; name: string; number: string; street: string | null; postal_code: string | null; city: string | null } | null;
      creator: { full_name: string } | null; approver: { full_name: string } | null;
    },
    lines: (lines.data ?? []) as { id: string; time_entry_id: string | null; line_type: string; entry_date: string | null; description: string; group_label: string | null; employee_name: string | null; minutes: number; billed_minutes: number; rate_chf: number; amount_chf: number }[],
    corrections: ((corrections.data ?? []) as unknown as { id: string; reason: string; amount_chf: number; created_at: string; profiles: { full_name: string } | null }[]),
    settings: settings.data,
  };
}
