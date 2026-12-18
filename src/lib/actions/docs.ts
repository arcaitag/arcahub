"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { storeFile } from "@/lib/server/files";
import { friendlyError, type ActionResult } from "@/lib/actions/util";
import { docToText, sanitizeDoc, SECRET_PATTERN } from "@/lib/tiptap-schema";

const uuid = z.uuid();
const space = z.enum(["customer", "kb"]);
const editPerm = (s: "customer" | "kb") => (s === "kb" ? "kb.edit" : "docs.edit") as "kb.edit" | "docs.edit";

function rev(spaceName: "customer" | "kb") {
  revalidatePath(spaceName === "kb" ? "/wissen" : "/dokumentation", "layout");
  revalidatePath("/kunden", "layout");
}

// ---------------------------------------------------------------- Ordner
export async function createFolder(input: { space: "customer" | "kb"; customer_id?: string | null; parent_id?: string | null; name: string }): Promise<ActionResult> {
  const sp = space.parse(input.space);
  const s = await assertStaff(editPerm(sp));
  const name = z.string().trim().min(1, "Name fehlt").max(200).safeParse(input.name);
  if (!name.success) return { ok: false, error: name.error.issues[0].message };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("doc_folders")
    .insert({ space: sp, customer_id: sp === "kb" ? null : uuid.parse(input.customer_id), parent_id: input.parent_id ? uuid.parse(input.parent_id) : null, name: name.data, created_by: s.id })
    .select("id")
    .single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(sp);
  return { ok: true, id: data.id };
}

export async function renameFolder(id: string, name: string): Promise<ActionResult> {
  await assertStaff();
  const n = z.string().trim().min(1).max(200).safeParse(name);
  if (!n.success) return { ok: false, error: "Ungültiger Name" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("doc_folders").update({ name: n.data }).eq("id", uuid.parse(id)).select("space").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(data.space);
  return { ok: true };
}

export async function moveFolder(id: string, parentId: string | null): Promise<ActionResult> {
  await assertStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.from("doc_folders").update({ parent_id: parentId ? uuid.parse(parentId) : null }).eq("id", uuid.parse(id)).select("space").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(data.space);
  return { ok: true };
}

export async function archiveFolder(id: string, archive: boolean): Promise<ActionResult> {
  await assertStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.from("doc_folders").update({ archived_at: archive ? new Date().toISOString() : null }).eq("id", uuid.parse(id)).select("space").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(data.space);
  return { ok: true };
}

export async function setFolderRoles(id: string, roleIds: string[]): Promise<ActionResult> {
  await assertStaff("admin.permissions");
  const supabase = await createClient();
  const { data, error } = await supabase.from("doc_folders").update({ restricted_role_ids: z.array(uuid).parse(roleIds) }).eq("id", uuid.parse(id)).select("space").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(data.space);
  return { ok: true };
}

export async function applyFolderTemplate(customerId: string, templateId: string): Promise<ActionResult> {
  await assertStaff("docs.edit");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("apply_folder_template", { p_customer: uuid.parse(customerId), p_template: uuid.parse(templateId) });
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev("customer");
  return { ok: true, message: `${data} Ordner angelegt` };
}

// ---------------------------------------------------------------- Dokumente
export async function createDocument(input: { space: "customer" | "kb"; customer_id?: string | null; folder_id?: string | null; title: string; template_id?: string | null }): Promise<ActionResult> {
  const sp = space.parse(input.space);
  const s = await assertStaff(editPerm(sp));
  const title = z.string().trim().min(1, "Titel fehlt").max(300).safeParse(input.title);
  if (!title.success) return { ok: false, error: title.error.issues[0].message };
  const supabase = await createClient();
  let content: unknown = { type: "doc", content: [] };
  if (input.template_id) {
    const { data: t } = await supabase.from("doc_templates").select("content").eq("id", uuid.parse(input.template_id)).eq("kind", "dokument").single();
    if (t?.content) content = t.content;
  }
  const clean = sanitizeDoc(content);
  const { data, error } = await supabase
    .from("documents")
    .insert({
      space: sp, customer_id: sp === "kb" ? null : uuid.parse(input.customer_id), folder_id: input.folder_id ? uuid.parse(input.folder_id) : null,
      title: title.data, content: clean, content_text: docToText(clean).slice(0, 500000), status: "entwurf", created_by: s.id, updated_by: s.id,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(sp);
  return { ok: true, id: data.id };
}

const saveSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  content: z.unknown().optional(),
  tags: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(30).optional(),
  status: z.enum(["entwurf", "aktuell", "ueberpruefung", "veraltet"]).optional(),
  review_interval_days: z.number().int().min(0).max(3650).nullable().optional(),
});

/** Autosave. Prüft serverseitig auf Zugangsdaten und bereinigt das Dokument. */
export async function saveDocument(id: string, patch: z.input<typeof saveSchema>): Promise<ActionResult<{ version: number; updated_at: string }>> {
  await assertStaff();
  const p = saveSchema.safeParse(patch);
  if (!p.success) return { ok: false, error: "Ungültige Eingabe" };
  const row: Record<string, unknown> = { ...p.data };
  if (p.data.content !== undefined) {
    const clean = sanitizeDoc(p.data.content);
    const text = docToText(clean);
    if (SECRET_PATTERN.test(text)) return { ok: false, error: "Das Dokument scheint ein Passwort oder einen Schlüssel zu enthalten. Bitte nur auf den Passwortmanager verweisen." };
    row.content = clean;
    row.content_text = text.slice(0, 500000);
  }
  if (p.data.title && SECRET_PATTERN.test(p.data.title)) return { ok: false, error: "Der Titel darf keine Zugangsdaten enthalten." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("documents").update(row).eq("id", uuid.parse(id)).select("version, updated_at, space").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  if (p.data.title || p.data.status || p.data.tags) rev(data.space);
  return { ok: true, data: { version: data.version, updated_at: data.updated_at } };
}

export async function markReviewed(id: string): Promise<ActionResult> {
  await assertStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.from("documents").update({ reviewed_at: new Date().toISOString(), status: "aktuell" }).eq("id", uuid.parse(id)).select("space").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(data.space);
  return { ok: true };
}

export async function moveDocument(id: string, folderId: string | null): Promise<ActionResult> {
  await assertStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.from("documents").update({ folder_id: folderId ? uuid.parse(folderId) : null }).eq("id", uuid.parse(id)).select("space").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(data.space);
  return { ok: true };
}

export async function archiveDocument(id: string, archive: boolean): Promise<ActionResult> {
  await assertStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.from("documents").update({ archived_at: archive ? new Date().toISOString() : null }).eq("id", uuid.parse(id)).select("space").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(data.space);
  return { ok: true };
}

export async function shareDocument(id: string, shared: boolean): Promise<ActionResult> {
  await assertStaff("docs.edit");
  const supabase = await createClient();
  const { error } = await supabase.from("documents").update({ shared_with_customer: shared }).eq("id", uuid.parse(id)).eq("space", "customer");
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev("customer");
  return { ok: true };
}

export async function toggleFavorite(id: string, on: boolean): Promise<ActionResult> {
  const s = await assertStaff();
  const supabase = await createClient();
  const { error } = on ? await supabase.from("favorites").upsert({ user_id: s.id, document_id: uuid.parse(id) }) : await supabase.from("favorites").delete().match({ user_id: s.id, document_id: uuid.parse(id) });
  if (error) return { ok: false, error: friendlyError(error.message) };
  revalidatePath("/dokumentation", "layout");
  revalidatePath("/wissen", "layout");
  return { ok: true };
}

export async function restoreVersion(documentId: string, versionId: string): Promise<ActionResult> {
  await assertStaff();
  const supabase = await createClient();
  const { data: v } = await supabase.from("document_versions").select("title, content, content_text").eq("id", uuid.parse(versionId)).eq("document_id", uuid.parse(documentId)).single();
  if (!v) return { ok: false, error: "Version nicht gefunden" };
  const { error } = await supabase.from("documents").update({ title: v.title, content: v.content, content_text: v.content_text }).eq("id", documentId);
  if (error) return { ok: false, error: friendlyError(error.message) };
  revalidatePath(`/dokumentation/${documentId}`);
  revalidatePath(`/wissen/${documentId}`);
  return { ok: true, message: "Version wiederhergestellt" };
}

export async function getVersion(documentId: string, versionId: string) {
  await assertStaff();
  const supabase = await createClient();
  const { data } = await supabase.from("document_versions").select("id, version, title, content, created_at").eq("id", uuid.parse(versionId)).eq("document_id", uuid.parse(documentId)).single();
  return data;
}

export async function uploadDocumentFile(documentId: string, fd: FormData): Promise<ActionResult<{ id: string; name: string; mime: string }>> {
  const s = await assertStaff();
  const supabase = await createClient();
  const { data: d } = await supabase.from("documents").select("id, customer_id, space").eq("id", uuid.parse(documentId)).single();
  if (!d) return { ok: false, error: "Dokument nicht gefunden" };
  if (!s.permissions.has(editPerm(d.space))) return { ok: false, error: "Keine Berechtigung" };
  const file = fd.get("file");
  if (!(file instanceof File)) return { ok: false, error: "Keine Datei" };
  // Wissensartikel: Dateien werden beim internen Kunden abgelegt
  const customerId = d.customer_id ?? (await supabase.rpc("internal_customer_id")).data;
  const r = await storeFile(s.id, customerId, d.space === "kb" ? "wissen" : "dokumentation", file, { document_id: d.id, is_internal: true });
  if (!r.ok) return { ok: false, error: r.error };
  return { ok: true, data: { id: r.id, name: r.name, mime: r.mime } };
}

// ---------------------------------------------------------------- Verknüpfungen
export async function linkTarget(documentId: string, targetType: "ticket" | "asset" | "project" | "document", targetId: string, link: boolean): Promise<ActionResult> {
  const s = await assertStaff();
  const supabase = await createClient();
  const row = { document_id: uuid.parse(documentId), target_type: z.enum(["ticket", "asset", "project", "document"]).parse(targetType), target_id: uuid.parse(targetId) };
  const { error } = link ? await supabase.from("document_links").upsert({ ...row, created_by: s.id }, { onConflict: "document_id,target_type,target_id" }) : await supabase.from("document_links").delete().match(row);
  if (error) return { ok: false, error: friendlyError(error.message) };
  revalidatePath(`/dokumentation/${documentId}`);
  revalidatePath(`/wissen/${documentId}`);
  return { ok: true };
}

export async function linkKbToFolder(folderId: string, documentId: string, link: boolean): Promise<ActionResult> {
  await assertStaff("docs.edit");
  const supabase = await createClient();
  const row = { folder_id: uuid.parse(folderId), document_id: uuid.parse(documentId) };
  const { error } = link ? await supabase.from("folder_kb_links").upsert(row) : await supabase.from("folder_kb_links").delete().match(row);
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev("customer");
  return { ok: true };
}

// ---------------------------------------------------------------- Vollständigkeit
export async function setRequirement(id: string, patch: { document_id?: string | null; not_applicable?: boolean; review_interval_days?: number }): Promise<ActionResult> {
  await assertStaff("docs.edit");
  const p = z.object({ document_id: z.uuid().nullable().optional(), not_applicable: z.boolean().optional(), review_interval_days: z.number().int().min(7).max(1095).optional() }).parse(patch);
  const supabase = await createClient();
  const { error } = await supabase.from("doc_requirements").update(p).eq("id", uuid.parse(id));
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev("customer");
  return { ok: true };
}

export async function addRequirement(customerId: string, label: string): Promise<ActionResult> {
  await assertStaff("docs.edit");
  const l = z.string().trim().min(2).max(200).parse(label);
  const supabase = await createClient();
  const { error } = await supabase.from("doc_requirements").insert({ customer_id: uuid.parse(customerId), label: l, review_interval_days: 365, sort: 999 });
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev("customer");
  return { ok: true };
}

export async function deleteRequirement(id: string): Promise<ActionResult> {
  await assertStaff("docs.edit");
  const supabase = await createClient();
  const { error } = await supabase.from("doc_requirements").delete().eq("id", uuid.parse(id));
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev("customer");
  return { ok: true };
}

// ---------------------------------------------------------------- Auswahl
export async function lookupLinkTargets(kind: "ticket" | "asset" | "project" | "document", customerId: string | null) {
  await assertStaff();
  const supabase = await createClient();
  if (kind === "ticket") {
    let q = supabase.from("tickets").select("id, number, subject").order("number", { ascending: false }).limit(200);
    if (customerId) q = q.eq("customer_id", customerId);
    return ((await q).data ?? []).map((t) => ({ value: t.id, label: `ARCA-${t.number} ${t.subject}` }));
  }
  if (kind === "asset") {
    let q = supabase.from("assets").select("id, name, inventory_number").is("archived_at", null).order("name").limit(300);
    if (customerId) q = q.eq("customer_id", customerId);
    return ((await q).data ?? []).map((a) => ({ value: a.id, label: a.name, hint: a.inventory_number }));
  }
  if (kind === "project") {
    let q = supabase.from("projects").select("id, number, name").order("name");
    if (customerId) q = q.eq("customer_id", customerId);
    return ((await q).data ?? []).map((p) => ({ value: p.id, label: `${p.number} ${p.name}` }));
  }
  let q = supabase.from("documents").select("id, title, space").is("archived_at", null).order("title").limit(400);
  q = customerId ? q.or(`customer_id.eq.${customerId},space.eq.kb`) : q.eq("space", "kb");
  return ((await q).data ?? []).map((d) => ({ value: d.id, label: d.title, hint: d.space === "kb" ? "Wissen" : undefined }));
}

export async function lookupDocTemplates() {
  await assertStaff();
  const supabase = await createClient();
  const { data } = await supabase.from("doc_templates").select("id, name").eq("kind", "dokument").order("sort");
  return (data ?? []).map((t) => ({ value: t.id, label: t.name }));
}
