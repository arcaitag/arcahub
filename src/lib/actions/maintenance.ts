"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionResult } from "@/lib/actions/util";

const uuid = z.uuid();
const planSchema = z.object({
  customer_id: uuid,
  title: z.string().trim().min(2, "Titel fehlt").max(200),
  description: z.string().trim().max(5000).nullable().optional().transform((v) => v || null),
  interval_unit: z.enum(["taeglich", "woechentlich", "monatlich", "quartalsweise", "halbjaehrlich", "jaehrlich"]),
  interval_count: z.coerce.number().int().min(1).max(52),
  next_due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Datum fehlt"),
  lead_days: z.coerce.number().int().min(0).max(60),
  assignee_id: uuid.nullable().optional().transform((v) => v || null),
  category_id: uuid.nullable().optional().transform((v) => v || null),
  priority: z.enum(["tief", "normal", "hoch", "kritisch"]),
  checklist: z.array(z.object({ label: z.string().trim().min(1).max(300) })).max(50),
  asset_ids: z.array(uuid).max(200),
  document_id: uuid.nullable().optional().transform((v) => v || null),
  skip_weekends: z.boolean(),
  is_active: z.boolean(),
});
export type PlanInput = z.input<typeof planSchema>;

function rev(customerId?: string) {
  revalidatePath("/wartungen");
  if (customerId) revalidatePath(`/kunden/${customerId}/wartungen`);
}

export async function saveMaintenancePlan(id: string | null, input: PlanInput): Promise<ActionResult> {
  await assertStaff("maintenance.manage");
  const p = planSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const supabase = await createClient();
  if (p.data.asset_ids.length) {
    const { count } = await supabase.from("assets").select("id", { count: "exact", head: true }).in("id", p.data.asset_ids).eq("customer_id", p.data.customer_id);
    if (count !== p.data.asset_ids.length) return { ok: false, error: "Geräte müssen zum gewählten Kunden gehören" };
  }
  const q = id ? supabase.from("maintenance_plans").update(p.data).eq("id", uuid.parse(id)) : supabase.from("maintenance_plans").insert(p.data);
  const { data, error } = await q.select("id").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(p.data.customer_id);
  return { ok: true, id: data.id };
}

export async function setPlanActive(id: string, active: boolean): Promise<ActionResult> {
  await assertStaff("maintenance.manage");
  const supabase = await createClient();
  const { data, error } = await supabase.from("maintenance_plans").update({ is_active: active }).eq("id", uuid.parse(id)).select("customer_id").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(data.customer_id);
  return { ok: true };
}

export async function deletePlan(id: string): Promise<ActionResult> {
  await assertStaff("maintenance.manage");
  const supabase = await createClient();
  const { data, error } = await supabase.from("maintenance_plans").delete().eq("id", uuid.parse(id)).select("customer_id").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(data.customer_id);
  return { ok: true };
}

export async function runPlanNow(id: string): Promise<ActionResult<{ number: number | null }>> {
  await assertStaff("maintenance.manage");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("run_maintenance_plan", { p_plan: uuid.parse(id) });
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev();
  revalidatePath("/tickets");
  return { ok: true, data: { number: (data as number | null) ?? null } };
}

export async function runAllDue(): Promise<ActionResult<{ count: number }>> {
  await assertStaff("maintenance.manage");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("run_maintenance_now");
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev();
  revalidatePath("/tickets");
  return { ok: true, data: { count: (data as number) ?? 0 } };
}

export async function planRuns(id: string) {
  await assertStaff();
  const supabase = await createClient();
  const { data } = await supabase.from("maintenance_runs").select("id, due_date, created_at, tickets(number, status)").eq("plan_id", uuid.parse(id)).order("due_date", { ascending: false }).limit(12);
  return ((data ?? []) as unknown as { id: string; due_date: string; created_at: string; tickets: { number: number; status: string } | null }[]);
}
