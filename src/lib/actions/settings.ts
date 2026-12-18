"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionResult } from "@/lib/actions/util";

const uuid = z.uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const chf = z.number().min(0).max(100000);
const rev = () => revalidatePath("/admin/einstellungen");
const done = (error: { message: string } | null): ActionResult => { if (error) return { ok: false, error: friendlyError(error.message) }; rev(); return { ok: true }; };

// ------------------------------------------------------------------ Allgemein
const general = z.object({
  company_name: z.string().trim().min(2).max(120), company_street: z.string().trim().max(120).nullable(), company_postal_code: z.string().trim().max(10).nullable(),
  company_city: z.string().trim().max(80).nullable(), company_phone: z.string().trim().max(40).nullable(), company_email: z.email().nullable(),
  support_email: z.email(), sso_domains: z.array(z.string().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i)).max(10),
  doc_review_default_days: z.number().int().min(7).max(1825), contract_reminder_days: z.number().int().min(1).max(365),
  auto_ack_enabled: z.boolean(), auto_ack_template: z.string().trim().min(10).max(4000),
  mfa_required: z.boolean(),
});
export async function saveGeneral(input: z.input<typeof general>): Promise<ActionResult> {
  await assertStaff("admin.settings");
  const p = general.safeParse(input);
  if (!p.success) return { ok: false, error: `Ungültige Angabe: ${p.error.issues[0]?.path.join(".")}` };
  const supabase = await createClient();
  if (p.data.mfa_required) {
    // Wer MFA für alle einschaltet, muss selbst schon mit zweitem Faktor angemeldet sein (sonst Aussperrung).
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const { data: cur } = await supabase.from("app_settings").select("mfa_required").single();
    if (!cur?.mfa_required && aal?.currentLevel !== "aal2")
      return { ok: false, error: "Richten Sie zuerst unter «Konto» Ihre eigene Zwei-Faktor-Anmeldung ein und melden Sie sich damit neu an." };
  }
  const { error } = await supabase.from("app_settings").update(p.data).eq("id", true);
  return done(error);
}

// ------------------------------------------------------------------ Ansätze
export async function addServiceRate(categoryId: string, rate: number, validFrom: string): Promise<ActionResult> {
  await assertStaff("finance.rates.edit");
  const supabase = await createClient();
  const { error } = await supabase.from("service_rates").insert({ service_category_id: uuid.parse(categoryId), rate_chf: chf.parse(rate), valid_from: date.parse(validFrom) });
  return done(error);
}
export async function deleteServiceRate(id: string): Promise<ActionResult> {
  await assertStaff("finance.rates.edit");
  const supabase = await createClient();
  const { error } = await supabase.from("service_rates").delete().eq("id", uuid.parse(id));
  return done(error);
}
export async function saveServiceCategory(id: string | null, input: { name: string; description?: string; is_billable_default: boolean; is_active: boolean }): Promise<ActionResult> {
  await assertStaff("finance.rates.edit");
  const p = z.object({ name: z.string().trim().min(2).max(60), description: z.string().trim().max(200).optional(), is_billable_default: z.boolean(), is_active: z.boolean() }).parse(input);
  const supabase = await createClient();
  const { error } = id ? await supabase.from("service_categories").update(p).eq("id", uuid.parse(id)) : await supabase.from("service_categories").insert({ ...p, sort: 99 });
  return done(error);
}
export async function addCustomerRate(customerId: string, categoryId: string, rate: number, validFrom: string): Promise<ActionResult> {
  await assertStaff("finance.rates.edit");
  const supabase = await createClient();
  const { error } = await supabase.from("customer_rates").insert({ customer_id: uuid.parse(customerId), service_category_id: uuid.parse(categoryId), rate_chf: chf.parse(rate), valid_from: date.parse(validFrom) });
  return done(error);
}
export async function deleteCustomerRate(id: string): Promise<ActionResult> {
  await assertStaff("finance.rates.edit");
  const supabase = await createClient();
  const { error } = await supabase.from("customer_rates").delete().eq("id", uuid.parse(id));
  return done(error);
}
const custBilling = z.object({
  rounding_minutes: z.number().int().min(1).max(60).nullable(), rounding_mode: z.enum(["auf", "kaufmaennisch", "ab"]).nullable(), minimum_minutes: z.number().int().min(0).max(240).nullable(),
  monthly_flat_chf: chf.nullable(), included_hours: z.number().min(0).max(1000).nullable(), travel_flat_chf: chf.nullable(), travel_billable: z.boolean(),
  billing_email: z.email().nullable(), notes: z.string().trim().max(1000).nullable(),
});
export async function saveCustomerBilling(customerId: string, input: z.input<typeof custBilling>): Promise<ActionResult> {
  await assertStaff("finance.rates.edit");
  const p = custBilling.safeParse(input);
  if (!p.success) return { ok: false, error: `Ungültige Angabe: ${p.error.issues[0]?.path.join(".")}` };
  const supabase = await createClient();
  const { error } = await supabase.from("customer_billing").upsert({ customer_id: uuid.parse(customerId), ...p.data });
  return done(error);
}

// ------------------------------------------------------------------ Verrechnung allgemein
const billing = z.object({
  vat_rate: z.number().min(0).max(30), rounding_minutes: z.number().int().min(1).max(60), rounding_mode: z.enum(["auf", "kaufmaennisch", "ab"]),
  minimum_minutes: z.number().int().min(0).max(240), travel_rate_chf: chf, payment_terms_days: z.number().int().min(0).max(120),
  invoice_prefix: z.string().regex(/^[A-Z]{1,6}$/), bank_iban: z.string().trim().regex(/^CH\d{2}[0-9A-Z ]{12,30}$/i, "IBAN ungültig").nullable(),
});
export async function saveBillingSettings(input: z.input<typeof billing>): Promise<ActionResult> {
  await assertStaff("finance.rates.edit");
  const p = billing.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Ungültige Angaben" };
  const supabase = await createClient();
  const { error } = await supabase.from("billing_settings").update(p.data).eq("id", true);
  return done(error);
}

// ------------------------------------------------------------------ SLA und Kategorien
const prioMinutes = z.object({ kritisch: z.number().int().min(5), hoch: z.number().int().min(5), normal: z.number().int().min(5), tief: z.number().int().min(5) });
export async function saveSla(id: string | null, input: { name: string; description?: string; response_minutes: z.input<typeof prioMinutes>; resolution_minutes: z.input<typeof prioMinutes>; is_default: boolean }): Promise<ActionResult> {
  await assertStaff("admin.settings");
  const p = z.object({ name: z.string().trim().min(2).max(60), description: z.string().trim().max(200).optional(), response_minutes: prioMinutes, resolution_minutes: prioMinutes, is_default: z.boolean() }).safeParse(input);
  if (!p.success) return { ok: false, error: "Ungültige Angaben (mindestens 5 Minuten)" };
  const supabase = await createClient();
  if (p.data.is_default) await supabase.from("sla_policies").update({ is_default: false }).neq("id", id ?? "00000000-0000-0000-0000-000000000000");
  const { error } = id ? await supabase.from("sla_policies").update(p.data).eq("id", uuid.parse(id)) : await supabase.from("sla_policies").insert(p.data);
  return done(error);
}
export async function saveTicketCategory(id: string | null, input: { name: string; is_active: boolean }): Promise<ActionResult> {
  await assertStaff("admin.settings");
  const p = z.object({ name: z.string().trim().min(2).max(60), is_active: z.boolean() }).parse(input);
  const supabase = await createClient();
  const { error } = id ? await supabase.from("ticket_categories").update(p).eq("id", uuid.parse(id)) : await supabase.from("ticket_categories").insert({ ...p, sort: 99 });
  return done(error);
}
