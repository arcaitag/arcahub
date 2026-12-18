"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionResult } from "@/lib/actions/util";

const uuid = z.uuid();
const opt = (max = 300) => z.preprocess((v) => (v === "" || v === undefined ? null : v), z.string().trim().max(max).nullable());
const optUuid = z.preprocess((v) => (v === "" || v === undefined || v === null ? null : v), z.uuid().nullable());

/** Hinweis auf Passwörter in Freitextfeldern abweisen (Zugangsdaten gehören in den Passwortmanager). */
const SECRET = /(passwor[dt]|kennwort|pwd|pin)\s*[:=]\s*\S+|api[_ -]?key\s*[:=]|-----BEGIN [A-Z ]*PRIVATE KEY-----/i;
const noSecret = (label: string) => (v: string | null) => (v && SECRET.test(v) ? `${label}: Bitte keine Passwörter oder Schlüssel speichern. Nur einen Verweis auf den Passwortmanager.` : null);

const customerSchema = z.object({
  name: z.string().trim().min(2, "Name ist zu kurz").max(200),
  short_name: opt(60),
  status: z.enum(["aktiv", "interessent", "inaktiv"]).default("aktiv"),
  street: opt(), postal_code: opt(20), city: opt(120), country: z.string().trim().max(2).default("CH"),
  phone: opt(60), email: z.preprocess((v) => (v === "" ? null : v), z.email("Ungültige E-Mail").nullable()), website: opt(200),
  domains: z.array(z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, "Ungültige Domäne")).max(20).default([]),
  industry: opt(120), opening_hours: opt(300), support_hours: opt(300),
  account_manager_id: optUuid, deputy_id: optUuid, sla_policy_id: optUuid,
  support_agreement: opt(2000), internal_notes: opt(5000), password_manager_ref: opt(300),
});

function parseCustomer(fd: FormData) {
  return customerSchema.safeParse({
    ...Object.fromEntries([...fd.entries()].filter(([k]) => k !== "domains" && k !== "template_id" && k !== "id")),
    domains: String(fd.get("domains") ?? "").split(/[\s,;]+/).map((d) => d.trim()).filter(Boolean),
  });
}

export async function createCustomer(fd: FormData): Promise<ActionResult> {
  await assertStaff("customers.manage");
  const p = parseCustomer(fd);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const err = noSecret("Interne Notizen")(p.data.internal_notes) ?? noSecret("Supportvereinbarung")(p.data.support_agreement);
  if (err) return { ok: false, error: err };
  const supabase = await createClient();
  const { data, error } = await supabase.from("customers").insert(p.data).select("id").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  const tpl = fd.get("template_id");
  if (tpl && typeof tpl === "string" && uuid.safeParse(tpl).success) {
    const r = await supabase.rpc("apply_folder_template", { p_customer: data.id, p_template: tpl });
    if (r.error) return { ok: true, id: data.id, message: "Kunde erstellt, Ordnervorlage konnte nicht angewendet werden" };
  }
  revalidatePath("/kunden");
  return { ok: true, id: data.id };
}

export async function updateCustomer(id: string, fd: FormData): Promise<ActionResult> {
  await assertStaff("customers.manage");
  const p = parseCustomer(fd);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const err = noSecret("Interne Notizen")(p.data.internal_notes) ?? noSecret("Supportvereinbarung")(p.data.support_agreement);
  if (err) return { ok: false, error: err };
  const supabase = await createClient();
  const { error } = await supabase.from("customers").update(p.data).eq("id", uuid.parse(id));
  if (error) return { ok: false, error: friendlyError(error.message) };
  revalidatePath(`/kunden/${id}`, "layout");
  return { ok: true, message: "Gespeichert" };
}

export async function archiveCustomer(id: string, archive: boolean): Promise<ActionResult> {
  await assertStaff("customers.manage");
  const supabase = await createClient();
  const { error } = await supabase.from("customers").update({ archived_at: archive ? new Date().toISOString() : null }).eq("id", uuid.parse(id)).eq("is_internal", false);
  if (error) return { ok: false, error: friendlyError(error.message) };
  revalidatePath("/kunden", "layout");
  return { ok: true };
}

// ---------------------------------------------------------------- Ansprechpartner
const contactSchema = z.object({
  first_name: z.string().trim().min(1, "Vorname fehlt").max(100),
  last_name: z.string().trim().min(1, "Nachname fehlt").max(100),
  email: z.preprocess((v) => (v === "" ? null : v), z.email("Ungültige E-Mail").nullable()),
  phone: opt(60), mobile: opt(60), job_title: opt(120), location_id: optUuid,
  is_primary: z.boolean(), is_escalation: z.boolean(), is_vip: z.boolean(), notes: opt(2000),
});

export async function saveContact(customerId: string, fd: FormData): Promise<ActionResult> {
  await assertStaff("customers.manage");
  const p = contactSchema.safeParse({
    ...Object.fromEntries(fd.entries()),
    is_primary: fd.get("is_primary") === "on", is_escalation: fd.get("is_escalation") === "on", is_vip: fd.get("is_vip") === "on",
  });
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const err = noSecret("Notizen")(p.data.notes);
  if (err) return { ok: false, error: err };
  const supabase = await createClient();
  const id = fd.get("id") ? uuid.parse(fd.get("id")) : null;
  if (p.data.is_primary) await supabase.from("contacts").update({ is_primary: false }).eq("customer_id", uuid.parse(customerId)).neq("id", id ?? "00000000-0000-0000-0000-000000000000");
  const res = id
    ? await supabase.from("contacts").update(p.data).eq("id", id).eq("customer_id", customerId)
    : await supabase.from("contacts").insert({ ...p.data, customer_id: uuid.parse(customerId) });
  if (res.error) return { ok: false, error: /contacts_email_unique|duplicate/.test(res.error.message) ? "Diese E-Mail-Adresse ist bereits einem Ansprechpartner zugeordnet" : friendlyError(res.error.message) };
  revalidatePath(`/kunden/${customerId}`, "layout");
  return { ok: true };
}

export async function archiveContact(id: string): Promise<ActionResult> {
  await assertStaff("customers.manage");
  const supabase = await createClient();
  const { error } = await supabase.from("contacts").update({ archived_at: new Date().toISOString(), is_primary: false }).eq("id", uuid.parse(id));
  if (error) return { ok: false, error: friendlyError(error.message) };
  revalidatePath("/kunden", "layout");
  return { ok: true };
}

// ---------------------------------------------------------------- Standorte
const locationSchema = z.object({ name: z.string().trim().min(1, "Name fehlt").max(200), street: opt(), postal_code: opt(20), city: opt(120), phone: opt(60), notes: opt(2000), is_primary: z.boolean() });

export async function saveLocation(customerId: string, fd: FormData): Promise<ActionResult> {
  await assertStaff("customers.manage");
  const p = locationSchema.safeParse({ ...Object.fromEntries(fd.entries()), is_primary: fd.get("is_primary") === "on" });
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const err = noSecret("Notizen")(p.data.notes);
  if (err) return { ok: false, error: err };
  const supabase = await createClient();
  const id = fd.get("id") ? uuid.parse(fd.get("id")) : null;
  if (p.data.is_primary) await supabase.from("locations").update({ is_primary: false }).eq("customer_id", uuid.parse(customerId));
  const res = id ? await supabase.from("locations").update(p.data).eq("id", id).eq("customer_id", customerId) : await supabase.from("locations").insert({ ...p.data, customer_id: uuid.parse(customerId) });
  if (res.error) return { ok: false, error: friendlyError(res.error.message) };
  revalidatePath(`/kunden/${customerId}`, "layout");
  return { ok: true };
}

export async function deleteLocation(id: string): Promise<ActionResult> {
  await assertStaff("customers.manage");
  const supabase = await createClient();
  const { error } = await supabase.from("locations").delete().eq("id", uuid.parse(id));
  if (error) return { ok: false, error: friendlyError(error.message) };
  revalidatePath("/kunden", "layout");
  return { ok: true };
}

export async function lookupFolderTemplates() {
  await assertStaff("customers.view");
  const supabase = await createClient();
  const { data } = await supabase.from("doc_templates").select("id, name, description").eq("kind", "ordner").order("name");
  return (data ?? []).map((t) => ({ value: t.id, label: t.name, hint: t.description ?? undefined }));
}

export async function lookupSlaPolicies() {
  await assertStaff("customers.view");
  const supabase = await createClient();
  const { data } = await supabase.from("sla_policies").select("id, name, is_default").order("name");
  return (data ?? []).map((t) => ({ value: t.id, label: t.name + (t.is_default ? " (Standard)" : "") }));
}
