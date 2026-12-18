"use server";
import { revalidatePath } from "next/cache";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { assertStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionResult } from "@/lib/actions/util";

const uuid = z.uuid();
const rev = () => { revalidatePath("/admin", "layout"); };

/** Zufälliges Initialpasswort (ohne verwechselbare Zeichen). Wird nur einmal angezeigt und nicht gespeichert. */
function initialPassword() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const parts = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => a[randomInt(a.length)]).join(""));
  return parts.join("-");
}

// ------------------------------------------------------------------ Benutzer
const createSchema = z.object({
  email: z.email("Ungültige E-Mail-Adresse").max(200),
  full_name: z.string().trim().min(2, "Name erforderlich").max(120),
  role_key: z.string().regex(/^[a-z_]{2,40}$/),
  job_title: z.string().trim().max(120).optional(),
  customer_id: uuid.nullable().optional(),
  contact_id: uuid.nullable().optional(),
});

export async function createUser(input: z.input<typeof createSchema>): Promise<ActionResult<{ password: string }>> {
  await assertStaff("admin.users");
  const p = createSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Ungültige Angaben" };
  const supabase = await createClient();
  const password = initialPassword();
  const { data, error } = await supabase.rpc("admin_create_user", { p_email: p.data.email, p_full_name: p.data.full_name, p_role_key: p.data.role_key, p_password: password, p_customer: p.data.customer_id ?? null, p_contact: p.data.contact_id ?? null });
  if (error) return { ok: false, error: friendlyError(error.message) };
  if (p.data.job_title) await supabase.from("profiles").update({ job_title: p.data.job_title }).eq("id", data as string);
  rev();
  return { ok: true, id: data as string, data: { password } };
}

const updateSchema = z.object({
  role_id: uuid, is_active: z.boolean(), restrict_customers: z.boolean(),
  job_title: z.string().trim().max(120).nullable(), phone: z.string().trim().max(40).nullable(),
  weekly_hours: z.number().min(0).max(60),
});

export async function updateUser(id: string, input: z.input<typeof updateSchema>): Promise<ActionResult> {
  await assertStaff("admin.users");
  const p = updateSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Ungültige Angaben" };
  const supabase = await createClient();
  const { error, count } = await supabase.from("profiles").update({ ...p.data, job_title: p.data.job_title || null, phone: p.data.phone || null }, { count: "exact" }).eq("id", uuid.parse(id));
  if (error) return { ok: false, error: friendlyError(error.message) };
  if (!count) return { ok: false, error: "Keine Berechtigung für diese Aktion" };
  rev();
  return { ok: true };
}

export async function activatePending(id: string, roleKey: string): Promise<ActionResult> {
  await assertStaff("admin.users");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_activate_user", { p_user: uuid.parse(id), p_role_key: z.string().regex(/^[a-z_]{2,40}$/).parse(roleKey) });
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev();
  return { ok: true };
}

export async function resetPassword(id: string): Promise<ActionResult<{ password: string }>> {
  await assertStaff("admin.users");
  const supabase = await createClient();
  const password = initialPassword();
  const { error } = await supabase.rpc("admin_reset_password", { p_user: uuid.parse(id), p_password: password });
  if (error) return { ok: false, error: friendlyError(error.message) };
  return { ok: true, data: { password } };
}

export async function setCustomerAccess(id: string, customerIds: string[]): Promise<ActionResult> {
  await assertStaff("admin.permissions");
  const uid = uuid.parse(id);
  const ids = z.array(uuid).max(1000).parse(customerIds);
  const supabase = await createClient();
  const { error: e1 } = await supabase.from("user_customer_access").delete().eq("user_id", uid);
  if (e1) return { ok: false, error: friendlyError(e1.message) };
  if (ids.length) {
    const { error } = await supabase.from("user_customer_access").insert(ids.map((c) => ({ user_id: uid, customer_id: c })));
    if (error) return { ok: false, error: friendlyError(error.message) };
  }
  rev();
  return { ok: true };
}

export async function setOverride(id: string, key: string, value: "standard" | "erlaubt" | "verweigert"): Promise<ActionResult> {
  await assertStaff("admin.permissions");
  const uid = uuid.parse(id);
  const k = z.string().regex(/^[a-z_.]{3,60}$/).parse(key);
  const supabase = await createClient();
  const { error } = value === "standard"
    ? await supabase.from("user_permission_overrides").delete().eq("user_id", uid).eq("permission_key", k)
    : await supabase.from("user_permission_overrides").upsert({ user_id: uid, permission_key: k, granted: value === "erlaubt" });
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev();
  return { ok: true };
}

// ------------------------------------------------------------------ Rollen
export async function setRolePermission(roleId: string, key: string, granted: boolean): Promise<ActionResult> {
  await assertStaff("admin.permissions");
  const rid = uuid.parse(roleId);
  const k = z.string().regex(/^[a-z_.]{3,60}$/).parse(key);
  const supabase = await createClient();
  const { error } = granted
    ? await supabase.from("role_permissions").upsert({ role_id: rid, permission_key: k })
    : await supabase.from("role_permissions").delete().eq("role_id", rid).eq("permission_key", k);
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev();
  return { ok: true };
}

export async function createRole(input: { name: string; description?: string; copy_from?: string | null }): Promise<ActionResult> {
  await assertStaff("admin.permissions");
  const p = z.object({ name: z.string().trim().min(2).max(60), description: z.string().trim().max(200).optional(), copy_from: uuid.nullable().optional() }).safeParse(input);
  if (!p.success) return { ok: false, error: "Name erforderlich" };
  const key = "custom_" + p.data.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30);
  const supabase = await createClient();
  const { data, error } = await supabase.from("roles").insert({ key, name: p.data.name, description: p.data.description || null, kind: "staff", is_system: false }).select("id").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  if (p.data.copy_from) {
    const { data: perms } = await supabase.from("role_permissions").select("permission_key").eq("role_id", p.data.copy_from);
    // Finanzrechte werden beim Kopieren bewusst nicht übernommen
    const { data: fin } = await supabase.from("permissions").select("key").eq("is_financial", true);
    const finSet = new Set((fin ?? []).map((f) => f.key));
    const rows = (perms ?? []).filter((x) => !finSet.has(x.permission_key)).map((x) => ({ role_id: data.id, permission_key: x.permission_key }));
    if (rows.length) await supabase.from("role_permissions").insert(rows);
  }
  rev();
  return { ok: true, id: data.id };
}

export async function deleteRole(id: string): Promise<ActionResult> {
  await assertStaff("admin.permissions");
  const supabase = await createClient();
  const rid = uuid.parse(id);
  const { count: used } = await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role_id", rid);
  if (used) return { ok: false, error: `Die Rolle ist ${used} Person(en) zugewiesen` };
  const { error, count } = await supabase.from("roles").delete({ count: "exact" }).eq("id", rid).eq("is_system", false);
  if (error) return { ok: false, error: friendlyError(error.message) };
  if (!count) return { ok: false, error: "Systemrollen können nicht gelöscht werden" };
  rev();
  return { ok: true };
}

// ------------------------------------------------------------------ Integrationen
export async function setIntegrationApproval(key: string, enabled: boolean): Promise<ActionResult> {
  const s = await assertStaff("admin.integrations");
  const k = z.string().regex(/^[a-z0-9_]{2,40}$/).parse(key);
  const supabase = await createClient();
  const { error, count } = await supabase.from("integrations").update({ enabled, approved_by: enabled ? s.id : null, approved_at: enabled ? new Date().toISOString() : null }, { count: "exact" }).eq("key", k);
  if (error) return { ok: false, error: friendlyError(error.message) };
  if (!count) return { ok: false, error: "Integration nicht gefunden" };
  rev();
  return { ok: true };
}

// ------------------------------------------------------------------ Vorlagen
export async function saveReplyTemplate(id: string | null, input: { name: string; body: string; is_internal: boolean }): Promise<ActionResult> {
  const s = await assertStaff("admin.templates");
  const p = z.object({ name: z.string().trim().min(2).max(80), body: z.string().trim().min(2).max(8000), is_internal: z.boolean() }).safeParse(input);
  if (!p.success) return { ok: false, error: "Name und Text erforderlich" };
  const supabase = await createClient();
  const { error } = id ? await supabase.from("reply_templates").update(p.data).eq("id", uuid.parse(id)) : await supabase.from("reply_templates").insert({ ...p.data, created_by: s.id });
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev();
  return { ok: true };
}
export async function deleteReplyTemplate(id: string): Promise<ActionResult> {
  await assertStaff("admin.templates");
  const supabase = await createClient();
  const { error } = await supabase.from("reply_templates").delete().eq("id", uuid.parse(id));
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev();
  return { ok: true };
}

// ------------------------------------------------------------------ Automatisierungen
export async function runAutomation(job: string): Promise<ActionResult> {
  await assertStaff("admin.automations");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("automation_run", { p_job: z.enum(["arca-maintenance", "arca-reminders", "arca-contracts"]).parse(job) });
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev();
  return { ok: true, message: data as string };
}
