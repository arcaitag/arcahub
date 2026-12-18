import "server-only";
import { createClient } from "@/lib/supabase/server";

export type PlanRow = {
  id: string; customer_id: string; customer_name: string; title: string; description: string | null; interval_unit: string; interval_count: number; next_due: string;
  lead_days: number; assignee_id: string | null; assignee_name: string | null; category_id: string | null; priority: string; checklist: { label: string }[];
  asset_ids: string[]; document_id: string | null; skip_weekends: boolean; is_active: boolean; last_generated_at: string | null;
};

export async function listPlans(customerId?: string) {
  const supabase = await createClient();
  let q = supabase
    .from("maintenance_plans")
    .select("id, customer_id, title, description, interval_unit, interval_count, next_due, lead_days, assignee_id, category_id, priority, checklist, asset_ids, document_id, skip_weekends, is_active, last_generated_at, customers(name), assignee:profiles!maintenance_plans_assignee_id_fkey(full_name)")
    .order("is_active", { ascending: false })
    .order("next_due");
  if (customerId) q = q.eq("customer_id", customerId);
  const { data } = await q;
  return ((data ?? []) as unknown as (Omit<PlanRow, "customer_name" | "assignee_name"> & { customers: { name: string } | null; assignee: { full_name: string } | null })[]).map(
    ({ customers, assignee, ...p }) => ({ ...p, checklist: (p.checklist ?? []).map((c) => (typeof c === "string" ? { label: c } : c)), customer_name: customers?.name ?? "", assignee_name: assignee?.full_name ?? null }) as PlanRow,
  );
}
