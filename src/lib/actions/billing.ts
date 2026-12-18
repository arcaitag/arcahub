"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionResult } from "@/lib/actions/util";

const uuid = z.uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const rev = (id?: string) => { revalidatePath("/verrechnung"); if (id) revalidatePath(`/verrechnung/${id}`); };

export async function createDraft(input: { customer_id: string; from: string; to: string; group_by: string; include_flat: boolean }): Promise<ActionResult> {
  await assertStaff("finance.billing");
  const p = z.object({ customer_id: uuid, from: date, to: date, group_by: z.enum(["ticket", "projekt", "kategorie", "keine"]), include_flat: z.boolean() }).safeParse(input);
  if (!p.success) return { ok: false, error: "Ungültige Angaben" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billing_create_draft", { p_customer: p.data.customer_id, p_from: p.data.from, p_to: p.data.to, p_group_by: p.data.group_by, p_include_flat: p.data.include_flat });
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev();
  return { ok: true, id: data as string };
}

export async function setInvoiceStatus(id: string, status: string): Promise<ActionResult> {
  await assertStaff("finance.billing");
  const supabase = await createClient();
  const { error } = await supabase.rpc("billing_set_status", { p_invoice: uuid.parse(id), p_status: z.enum(["entwurf", "freigegeben", "verrechnet", "storniert"]).parse(status) });
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(id);
  return { ok: true };
}

export async function removeLine(invoiceId: string, lineId: string): Promise<ActionResult> {
  await assertStaff("finance.billing");
  const supabase = await createClient();
  const { error } = await supabase.rpc("billing_remove_line", { p_line: uuid.parse(lineId) });
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(invoiceId);
  return { ok: true };
}

export async function addCorrection(id: string, reason: string, amount: string): Promise<ActionResult> {
  await assertStaff("finance.billing");
  const n = Number(amount.replace(/'/g, "").replace(",", "."));
  if (!Number.isFinite(n) || n === 0 || Math.abs(n) > 1_000_000) return { ok: false, error: "Ungültiger Betrag" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("billing_add_correction", { p_invoice: uuid.parse(id), p_reason: z.string().trim().min(3, "Begründung erforderlich").max(300).parse(reason), p_amount: Math.round(n * 100) / 100 });
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(id);
  return { ok: true };
}

export async function releaseInvoice(id: string, release: boolean, withAmounts: boolean): Promise<ActionResult> {
  await assertStaff("finance.billing");
  const supabase = await createClient();
  const { error } = await supabase.rpc("billing_release", { p_invoice: uuid.parse(id), p_release: release, p_with_amounts: withAmounts });
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(id);
  return { ok: true };
}

export async function updateInvoiceNotes(id: string, notes: string): Promise<ActionResult> {
  await assertStaff("finance.billing");
  const supabase = await createClient();
  const { error } = await supabase.rpc("billing_update_notes", { p_invoice: uuid.parse(id), p_notes: z.string().max(2000).parse(notes) });
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(id);
  return { ok: true };
}
