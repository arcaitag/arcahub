"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionResult } from "@/lib/actions/util";
import { SECRET_PATTERN } from "@/lib/tiptap-schema";

const uuid = z.uuid();
const optStr = (max: number) => z.string().trim().max(max).nullable().optional().transform((v) => v || null);
const optDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().or(z.literal("")).transform((v) => v || null);
const optInt = (min: number, max: number) => z.union([z.number(), z.string()]).nullable().optional().transform((v, ctx) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) { ctx.addIssue({ code: "custom", message: `Wert zwischen ${min} und ${max} erwartet` }); return z.NEVER; }
  return n;
});
const optMoney = z.union([z.number(), z.string()]).nullable().optional().transform((v, ctx) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(/'/g, "").replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > 10_000_000) { ctx.addIssue({ code: "custom", message: "Ungültiger Betrag" }); return z.NEVER; }
  return Math.round(n * 100) / 100;
});
const notes = optStr(5000).refine((v) => !v || !SECRET_PATTERN.test(v), "Notizen: Bitte keine Passwörter oder Lizenzschlüssel speichern. Nur einen Verweis auf den Passwortmanager.");

const contractSchema = z.object({
  customer_id: uuid,
  type: z.enum(["support", "wartung", "microsoft365", "software", "internet", "telefonie", "hosting", "garantie", "leasing", "sonstiges"]),
  title: z.string().trim().min(2, "Titel fehlt").max(200),
  provider: optStr(160), reference: optStr(120),
  start_date: optDate, end_date: optDate,
  notice_period_days: optInt(0, 1095), auto_renew: z.boolean(), renewal_months: optInt(1, 120),
  included_hours_per_month: optMoney,
  responsible_id: uuid.nullable().optional().transform((v) => v || null),
  status: z.enum(["entwurf", "aktiv", "gekuendigt", "abgelaufen"]),
  reminder_days: optInt(0, 365).transform((v) => v ?? 60),
  notes,
});
const contractFin = z.object({ cost_chf: optMoney, price_chf: optMoney, billing_interval: z.enum(["monatlich", "quartalsweise", "jaehrlich", "einmalig"]).nullable().optional().or(z.literal("")).transform((v) => v || null) });

export type ContractInput = z.input<typeof contractSchema> & { fin?: z.input<typeof contractFin> };

function rev(customerId?: string) {
  revalidatePath("/vertraege");
  revalidatePath("/lizenzen");
  if (customerId) revalidatePath(`/kunden/${customerId}`, "layout");
}

export async function saveContract(id: string | null, input: ContractInput): Promise<ActionResult> {
  const s = await assertStaff("contracts.manage");
  const p = contractSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  if (p.data.start_date && p.data.end_date && p.data.end_date < p.data.start_date) return { ok: false, error: "Das Vertragsende liegt vor dem Beginn" };
  const supabase = await createClient();
  const q = id ? supabase.from("contracts").update(p.data).eq("id", uuid.parse(id)) : supabase.from("contracts").insert(p.data);
  const { data, error } = await q.select("id").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  // Beträge nur mit Finanzberechtigung (RLS prüft zusätzlich)
  if (input.fin && s.permissions.has("finance.contracts.view")) {
    const f = contractFin.safeParse(input.fin);
    if (!f.success) return { ok: false, error: f.error.issues[0].message };
    const { error: fe } = await supabase.from("contract_financials").upsert({ contract_id: data.id, ...f.data, updated_at: new Date().toISOString() });
    if (fe) return { ok: false, error: friendlyError(fe.message) };
  }
  rev(p.data.customer_id);
  return { ok: true, id: data.id };
}

export async function deleteContract(id: string): Promise<ActionResult> {
  await assertStaff("contracts.manage");
  const supabase = await createClient();
  const { data, error } = await supabase.from("contracts").delete().eq("id", uuid.parse(id)).select("customer_id").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(data.customer_id);
  return { ok: true };
}

const licenseSchema = z.object({
  customer_id: uuid,
  contract_id: uuid.nullable().optional().transform((v) => v || null),
  product: z.string().trim().min(2, "Produkt fehlt").max(200),
  vendor: optStr(160),
  license_type: z.enum(["abo", "kauf", "oem", "volumen", "open_source"]),
  quantity: optInt(0, 100000).transform((v) => v ?? 1),
  assigned: optInt(0, 100000).transform((v) => v ?? 0),
  start_date: optDate, renewal_date: optDate,
  license_reference: optStr(160).refine((v) => !v || !/[A-Z0-9]{5}(-[A-Z0-9]{5}){3,}/i.test(v), "Bitte keinen Lizenzschlüssel erfassen, nur eine Referenz (z. B. Vertragsnummer)"),
  notes,
});
const licenseFin = z.object({ unit_cost_chf: optMoney, unit_price_chf: optMoney, billing_interval: z.enum(["monatlich", "jaehrlich", "einmalig"]).nullable().optional().or(z.literal("")).transform((v) => v || null) });
export type LicenseInput = z.input<typeof licenseSchema> & { fin?: z.input<typeof licenseFin> };

export async function saveLicense(id: string | null, input: LicenseInput): Promise<ActionResult> {
  const s = await assertStaff("contracts.manage");
  const p = licenseSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const supabase = await createClient();
  if (p.data.contract_id) {
    const { data: c } = await supabase.from("contracts").select("customer_id").eq("id", p.data.contract_id).maybeSingle();
    if (!c || c.customer_id !== p.data.customer_id) return { ok: false, error: "Der Vertrag gehört zu einem anderen Kunden" };
  }
  const q = id ? supabase.from("licenses").update(p.data).eq("id", uuid.parse(id)) : supabase.from("licenses").insert(p.data);
  const { data, error } = await q.select("id").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  if (input.fin && s.permissions.has("finance.contracts.view")) {
    const f = licenseFin.safeParse(input.fin);
    if (!f.success) return { ok: false, error: f.error.issues[0].message };
    const { error: fe } = await supabase.from("license_financials").upsert({ license_id: data.id, ...f.data, updated_at: new Date().toISOString() });
    if (fe) return { ok: false, error: friendlyError(fe.message) };
  }
  rev(p.data.customer_id);
  return { ok: true, id: data.id };
}

export async function deleteLicense(id: string): Promise<ActionResult> {
  await assertStaff("contracts.manage");
  const supabase = await createClient();
  const { data, error } = await supabase.from("licenses").delete().eq("id", uuid.parse(id)).select("customer_id").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(data.customer_id);
  return { ok: true };
}

export async function lookupContracts(customerId: string) {
  await assertStaff("contracts.view");
  const supabase = await createClient();
  const { data } = await supabase.from("contracts").select("id, title, type").eq("customer_id", uuid.parse(customerId)).order("title");
  return (data ?? []).map((c) => ({ value: c.id, label: c.title }));
}
