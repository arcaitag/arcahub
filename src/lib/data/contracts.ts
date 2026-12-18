import "server-only";
import { createClient } from "@/lib/supabase/server";

export type ContractRow = {
  id: string; customer_id: string; customer_name: string; type: string; title: string; provider: string | null; reference: string | null; start_date: string | null; end_date: string | null;
  notice_period_days: number | null; notice_deadline: string | null; auto_renew: boolean; renewal_months: number | null; included_hours_per_month: number | null;
  responsible_id: string | null; responsible_name: string | null; status: string; reminder_days: number; notes: string | null;
  fin?: { cost_chf: number | null; price_chf: number | null; billing_interval: string | null } | null;
};
export type LicenseRow = {
  id: string; customer_id: string; customer_name: string; contract_id: string | null; contract_title: string | null; product: string; vendor: string | null; license_type: string;
  quantity: number; assigned: number; start_date: string | null; renewal_date: string | null; license_reference: string | null; notes: string | null;
  fin?: { unit_cost_chf: number | null; unit_price_chf: number | null; billing_interval: string | null } | null;
};

/** Finanzdaten werden nur geladen, wenn die Berechtigung vorhanden ist (zusätzlich durch RLS geschützt). */
export async function listContracts(opts: { customerId?: string; withFinance: boolean }) {
  const supabase = await createClient();
  let q = supabase.from("contracts").select("*, customers(name), responsible:profiles!contracts_responsible_id_fkey(full_name)").order("notice_deadline", { ascending: true, nullsFirst: false }).order("title");
  if (opts.customerId) q = q.eq("customer_id", opts.customerId);
  const { data } = await q;
  const rows = ((data ?? []) as unknown as (ContractRow & { customers: { name: string } | null; responsible: { full_name: string } | null })[]).map(({ customers, responsible, ...c }) => ({
    ...c, customer_name: customers?.name ?? "", responsible_name: responsible?.full_name ?? null,
  })) as ContractRow[];
  if (opts.withFinance && rows.length) {
    const { data: f } = await supabase.from("contract_financials").select("contract_id, cost_chf, price_chf, billing_interval").in("contract_id", rows.map((r) => r.id));
    const m = new Map((f ?? []).map((x) => [x.contract_id, x]));
    for (const r of rows) {
      const x = m.get(r.id);
      r.fin = x ? { cost_chf: x.cost_chf, price_chf: x.price_chf, billing_interval: x.billing_interval } : null;
    }
  }
  return rows;
}

export async function listLicenses(opts: { customerId?: string; withFinance: boolean }) {
  const supabase = await createClient();
  let q = supabase.from("licenses").select("*, customers(name), contracts(title)").order("renewal_date", { ascending: true, nullsFirst: false }).order("product");
  if (opts.customerId) q = q.eq("customer_id", opts.customerId);
  const { data } = await q;
  const rows = ((data ?? []) as unknown as (LicenseRow & { customers: { name: string } | null; contracts: { title: string } | null })[]).map(({ customers, contracts, ...l }) => ({
    ...l, customer_name: customers?.name ?? "", contract_title: contracts?.title ?? null,
  })) as LicenseRow[];
  if (opts.withFinance && rows.length) {
    const { data: f } = await supabase.from("license_financials").select("license_id, unit_cost_chf, unit_price_chf, billing_interval").in("license_id", rows.map((r) => r.id));
    const m = new Map((f ?? []).map((x) => [x.license_id, x]));
    for (const r of rows) {
      const x = m.get(r.id);
      r.fin = x ? { unit_cost_chf: x.unit_cost_chf, unit_price_chf: x.unit_price_chf, billing_interval: x.billing_interval } : null;
    }
  }
  return rows;
}
