"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { storeFile } from "@/lib/server/files";
import { friendlyError, type ActionResult } from "@/lib/actions/util";
import { OPEN_STATUSES } from "@/lib/labels";

const uuid = z.uuid();
const optUuid = z.preprocess((v) => (v === "" || v === null || v === undefined ? null : v), z.uuid().nullable());
const status = z.enum(["neu", "zugewiesen", "in_bearbeitung", "warten_kunde", "warten_drittanbieter", "geplant", "geloest", "abgeschlossen", "storniert"]);
const priority = z.enum(["tief", "normal", "hoch", "kritisch"]);

async function ticketById(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("tickets").select("id, number, customer_id, subject, description, status, priority, category_id, contact_id, location_id, assignee_id, project_id").eq("id", id).single();
  return data;
}

function refresh(number?: number) {
  revalidatePath("/tickets");
  if (number) revalidatePath(`/tickets/${number}`);
}

// ------------------------------------------------------------------ Erstellen
const createSchema = z.object({
  subject: z.string().trim().min(3, "Betreff ist zu kurz").max(300),
  description: z.string().max(20000).optional().nullable(),
  customer_id: z.uuid({ message: "Bitte einen Kunden wählen" }),
  contact_id: optUuid,
  location_id: optUuid,
  assignee_id: optUuid,
  category_id: optUuid,
  project_id: optUuid,
  parent_id: optUuid,
  priority: priority.default("normal"),
  source: z.enum(["intern", "telefon", "email", "portal", "monitoring"]).default("intern"),
  asset_ids: z.array(z.uuid()).default([]),
});

export async function createTicket(fd: FormData): Promise<ActionResult<{ number: number }>> {
  const s = await assertStaff("tickets.edit");
  const parsed = createSchema.safeParse({
    subject: fd.get("subject"), description: fd.get("description") || null, customer_id: fd.get("customer_id"), contact_id: fd.get("contact_id"),
    location_id: fd.get("location_id"), assignee_id: fd.get("assignee_id"), category_id: fd.get("category_id"), project_id: fd.get("project_id"),
    parent_id: fd.get("parent_id"), priority: fd.get("priority") || "normal", source: fd.get("source") || "intern",
    asset_ids: fd.getAll("asset_ids").map(String).filter(Boolean),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { asset_ids, ...row } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("tickets").insert({ ...row, created_by: s.id }).select("id, number").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  if (asset_ids.length) await supabase.from("ticket_assets").insert(asset_ids.map((a) => ({ ticket_id: data.id, asset_id: a })));
  for (const f of fd.getAll("files")) {
    if (f instanceof File && f.size) await storeFile(s.id, row.customer_id, "tickets", f, { ticket_id: data.id, is_internal: true });
  }
  refresh();
  return { ok: true, id: data.id, data: { number: data.number } };
}

// ------------------------------------------------------------------ Felder ändern
const patchSchema = z
  .object({
    subject: z.string().trim().min(3).max(300),
    description: z.string().max(20000).nullable(),
    status,
    priority,
    assignee_id: optUuid,
    category_id: optUuid,
    contact_id: optUuid,
    location_id: optUuid,
    project_id: optUuid,
    scheduled_at: z.string().datetime({ offset: true }).nullable(),
    follow_up_at: z.string().datetime({ offset: true }).nullable(),
    follow_up_note: z.string().max(500).nullable(),
    customer_id: z.uuid(),
  })
  .partial();

export async function updateTicket(id: string, patch: z.input<typeof patchSchema>): Promise<ActionResult> {
  await assertStaff("tickets.edit");
  uuid.parse(id);
  const parsed = patchSchema.safeParse(patch);
  if (!parsed.success) return { ok: false, error: "Ungültige Eingabe" };
  const supabase = await createClient();
  const data = { ...parsed.data };
  // Kundenwechsel: abhängige Felder zurücksetzen
  if (data.customer_id) Object.assign(data, { contact_id: null, location_id: null, project_id: null });
  const { data: t, error } = await supabase.from("tickets").update(data).eq("id", id).select("number").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  if (data.customer_id) await supabase.from("ticket_assets").delete().eq("ticket_id", id);
  refresh(t.number);
  return { ok: true };
}

export async function bulkUpdateTickets(ids: string[], patch: { status?: string; assignee_id?: string | null; priority?: string }): Promise<ActionResult> {
  await assertStaff("tickets.edit");
  const list = z.array(uuid).max(200).parse(ids);
  const p = z.object({ status: status.optional(), priority: priority.optional(), assignee_id: optUuid.optional() }).parse(patch);
  const supabase = await createClient();
  const { error } = await supabase.from("tickets").update(p).in("id", list);
  if (error) return { ok: false, error: friendlyError(error.message) };
  refresh();
  return { ok: true };
}

export async function takeTicket(id: string): Promise<ActionResult> {
  const s = await assertStaff("tickets.edit");
  const supabase = await createClient();
  const { data: t, error } = await supabase.from("tickets").update({ assignee_id: s.id, status: "in_bearbeitung" }).eq("id", uuid.parse(id)).select("number").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  refresh(t.number);
  return { ok: true };
}

// ------------------------------------------------------------------ Kommunikation
/** Öffentliche Antwort an den Kunden (Portal und, falls Integration aktiv, E-Mail). */
export async function replyToCustomer(ticketId: string, body: string, opts: { setStatus?: string; viaEmail?: boolean }): Promise<ActionResult> {
  const s = await assertStaff("tickets.edit");
  const text = z.string().trim().min(1, "Nachricht ist leer").max(20000).safeParse(body);
  if (!text.success) return { ok: false, error: text.error.issues[0].message };
  const t = await ticketById(uuid.parse(ticketId));
  if (!t) return { ok: false, error: "Ticket nicht gefunden" };
  const supabase = await createClient();
  const { error } = await supabase.from("ticket_messages").insert({
    ticket_id: t.id, author_id: s.id, author_name: s.fullName, author_email: null, direction: "outbound",
    channel: opts.viaEmail ? "email" : "portal", body: text.data,
  });
  if (error) return { ok: false, error: friendlyError(error.message) };
  const next = opts.setStatus ? status.safeParse(opts.setStatus) : null;
  if (next?.success) await supabase.from("tickets").update({ status: next.data }).eq("id", t.id);
  else if (t.status === "neu" || t.status === "zugewiesen") await supabase.from("tickets").update({ status: "in_bearbeitung", assignee_id: t.assignee_id ?? s.id }).eq("id", t.id);
  refresh(t.number);
  return { ok: true, message: "Antwort gesendet" };
}

/** Interne Notiz. Wird ausschliesslich in ticket_notes gespeichert und nie an Kunden übermittelt. */
export async function addInternalNote(ticketId: string, body: string): Promise<ActionResult> {
  const s = await assertStaff("tickets.view");
  const text = z.string().trim().min(1, "Notiz ist leer").max(20000).safeParse(body);
  if (!text.success) return { ok: false, error: text.error.issues[0].message };
  const t = await ticketById(uuid.parse(ticketId));
  if (!t) return { ok: false, error: "Ticket nicht gefunden" };
  const supabase = await createClient();
  // Erwähnungen @Vorname.Nachname bzw. @Initialen auflösen
  const { data: staff } = await supabase.rpc("staff_directory");
  const mentions = new Set<string>();
  for (const m of text.data.matchAll(/@([\p{L}.\-]{2,60})/gu)) {
    const key = m[1].toLowerCase();
    for (const p of (staff ?? []) as { id: string; full_name: string; initials: string }[]) {
      const dotted = p.full_name.toLowerCase().replace(/\s+/g, ".");
      if (key === dotted || key === p.initials.toLowerCase() || key === p.full_name.split(" ")[0].toLowerCase()) mentions.add(p.id);
    }
  }
  mentions.delete(s.id);
  const { error } = await supabase.from("ticket_notes").insert({ ticket_id: t.id, author_id: s.id, body: text.data, mentions: [...mentions] });
  if (error) return { ok: false, error: friendlyError(error.message) };
  refresh(t.number);
  return { ok: true, message: "Notiz gespeichert" };
}

export async function deleteInternalNote(id: string): Promise<ActionResult> {
  await assertStaff("tickets.view");
  const supabase = await createClient();
  const { error, count } = await supabase.from("ticket_notes").delete({ count: "exact" }).eq("id", uuid.parse(id));
  if (error || !count) return { ok: false, error: "Notiz kann nicht gelöscht werden" };
  refresh();
  return { ok: true };
}

// ------------------------------------------------------------------ Dateien
export async function uploadTicketFiles(ticketId: string, fd: FormData): Promise<ActionResult<{ ids: string[] }>> {
  const s = await assertStaff("tickets.edit");
  const t = await ticketById(uuid.parse(ticketId));
  if (!t) return { ok: false, error: "Ticket nicht gefunden" };
  const shared = fd.get("shared") === "1";
  const ids: string[] = [];
  const errors: string[] = [];
  for (const f of fd.getAll("files")) {
    if (!(f instanceof File) || !f.size) continue;
    const r = await storeFile(s.id, t.customer_id, "tickets", f, { ticket_id: t.id, is_internal: !shared });
    if (r.ok) ids.push(r.id);
    else errors.push(r.error);
  }
  refresh(t.number);
  if (errors.length && !ids.length) return { ok: false, error: errors.join(", ") };
  return { ok: true, data: { ids }, message: errors.length ? `Teilweise hochgeladen: ${errors.join(", ")}` : undefined };
}

export async function setFileShared(fileId: string, shared: boolean): Promise<ActionResult> {
  await assertStaff("tickets.edit");
  const supabase = await createClient();
  // Update über RLS (files hat keine allgemeine Update-Policy) -> Funktion
  const { error } = await supabase.rpc("set_file_shared", { p_file: uuid.parse(fileId), p_shared: shared });
  if (error) return { ok: false, error: friendlyError(error.message) };
  refresh();
  return { ok: true };
}

export async function deleteFile(fileId: string): Promise<ActionResult> {
  await assertStaff();
  const supabase = await createClient();
  const { data: f } = await supabase.from("files").select("id, storage_path").eq("id", uuid.parse(fileId)).single();
  if (!f) return { ok: false, error: "Datei nicht gefunden" };
  const { error, count } = await supabase.from("files").delete({ count: "exact" }).eq("id", f.id);
  if (error || !count) return { ok: false, error: "Keine Berechtigung" };
  await supabase.storage.from("arca-files").remove([f.storage_path]);
  revalidatePath("/", "layout");
  return { ok: true };
}

// ------------------------------------------------------------------ Checkliste
export async function addChecklistItem(ticketId: string, label: string): Promise<ActionResult> {
  await assertStaff("tickets.edit");
  const l = z.string().trim().min(1).max(300).parse(label);
  const supabase = await createClient();
  const { count } = await supabase.from("ticket_checklist_items").select("id", { count: "exact", head: true }).eq("ticket_id", ticketId);
  const { error } = await supabase.from("ticket_checklist_items").insert({ ticket_id: uuid.parse(ticketId), label: l, sort: (count ?? 0) + 1 });
  if (error) return { ok: false, error: friendlyError(error.message) };
  refresh();
  return { ok: true };
}

export async function toggleChecklistItem(id: string, done: boolean): Promise<ActionResult> {
  const s = await assertStaff("tickets.edit");
  const supabase = await createClient();
  const { error } = await supabase.from("ticket_checklist_items").update({ is_done: done, done_by: done ? s.id : null, done_at: done ? new Date().toISOString() : null }).eq("id", uuid.parse(id));
  if (error) return { ok: false, error: friendlyError(error.message) };
  refresh();
  return { ok: true };
}

export async function deleteChecklistItem(id: string): Promise<ActionResult> {
  await assertStaff("tickets.edit");
  const supabase = await createClient();
  await supabase.from("ticket_checklist_items").delete().eq("id", uuid.parse(id));
  refresh();
  return { ok: true };
}

// ------------------------------------------------------------------ Verknüpfungen
export async function linkAsset(ticketId: string, assetId: string, link: boolean): Promise<ActionResult> {
  await assertStaff("tickets.edit");
  const supabase = await createClient();
  const row = { ticket_id: uuid.parse(ticketId), asset_id: uuid.parse(assetId) };
  const { error } = link ? await supabase.from("ticket_assets").upsert(row) : await supabase.from("ticket_assets").delete().match(row);
  if (error) return { ok: false, error: friendlyError(error.message) };
  refresh();
  return { ok: true };
}

export async function linkDocument(ticketId: string, documentId: string, link: boolean): Promise<ActionResult> {
  const s = await assertStaff("tickets.edit");
  const supabase = await createClient();
  const row = { document_id: uuid.parse(documentId), target_type: "ticket", target_id: uuid.parse(ticketId) };
  const { error } = link ? await supabase.from("document_links").upsert({ ...row, created_by: s.id }, { onConflict: "document_id,target_type,target_id" }) : await supabase.from("document_links").delete().match(row);
  if (error) return { ok: false, error: friendlyError(error.message) };
  refresh();
  return { ok: true };
}

export async function setParticipants(ticketId: string, userIds: string[]): Promise<ActionResult> {
  await assertStaff("tickets.edit");
  const id = uuid.parse(ticketId);
  const list = z.array(uuid).max(30).parse(userIds);
  const supabase = await createClient();
  await supabase.from("ticket_participants").delete().eq("ticket_id", id);
  if (list.length) await supabase.from("ticket_participants").insert(list.map((u) => ({ ticket_id: id, user_id: u })));
  refresh();
  return { ok: true };
}

// ------------------------------------------------------------------ Zusammenführen, Duplizieren, Archivieren
export async function mergeTicket(sourceId: string, targetNumber: number): Promise<ActionResult<{ number: number }>> {
  await assertStaff("tickets.edit");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("merge_tickets", { p_source: uuid.parse(sourceId), p_target_number: z.number().int().positive().parse(targetNumber) });
  if (error) return { ok: false, error: friendlyError(error.message) };
  refresh();
  return { ok: true, data: { number: data as number } };
}

export async function duplicateTicket(id: string): Promise<ActionResult<{ number: number }>> {
  const s = await assertStaff("tickets.edit");
  const t = await ticketById(uuid.parse(id));
  if (!t) return { ok: false, error: "Ticket nicht gefunden" };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tickets")
    .insert({
      subject: `${t.subject} (Kopie)`.slice(0, 300), description: t.description, customer_id: t.customer_id, contact_id: t.contact_id, location_id: t.location_id,
      category_id: t.category_id, priority: t.priority, project_id: t.project_id, created_by: s.id, source: "intern",
    })
    .select("id, number")
    .single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  const { data: items } = await supabase.from("ticket_checklist_items").select("label, sort").eq("ticket_id", t.id);
  if (items?.length) await supabase.from("ticket_checklist_items").insert(items.map((i) => ({ ...i, ticket_id: data.id })));
  const { data: assets } = await supabase.from("ticket_assets").select("asset_id").eq("ticket_id", t.id);
  if (assets?.length) await supabase.from("ticket_assets").insert(assets.map((a) => ({ ticket_id: data.id, asset_id: a.asset_id })));
  refresh();
  return { ok: true, data: { number: data.number } };
}

export async function archiveTicket(id: string, archive: boolean): Promise<ActionResult> {
  await assertStaff("tickets.archive");
  const supabase = await createClient();
  const { data: t, error } = await supabase.from("tickets").update({ archived_at: archive ? new Date().toISOString() : null }).eq("id", uuid.parse(id)).select("number").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  refresh(t.number);
  return { ok: true };
}

// ------------------------------------------------------------------ Gespeicherte Filter
export async function saveFilter(name: string, filter: Record<string, string>): Promise<ActionResult> {
  const s = await assertStaff("tickets.view");
  const n = z.string().trim().min(1).max(60).parse(name);
  const f = z.record(z.string(), z.string().max(200)).parse(filter);
  const supabase = await createClient();
  const { error } = await supabase.from("saved_filters").insert({ user_id: s.id, module: "tickets", name: n, filter: f });
  if (error) return { ok: false, error: friendlyError(error.message) };
  revalidatePath("/tickets");
  return { ok: true };
}

export async function deleteFilter(id: string): Promise<ActionResult> {
  await assertStaff("tickets.view");
  const supabase = await createClient();
  await supabase.from("saved_filters").delete().eq("id", uuid.parse(id));
  revalidatePath("/tickets");
  return { ok: true };
}

// ------------------------------------------------------------------ Wissensartikel aus Ticket
export async function createKbFromTicket(ticketId: string, folderId: string | null): Promise<ActionResult<{ id: string }>> {
  const s = await assertStaff("kb.edit");
  const t = await ticketById(uuid.parse(ticketId));
  if (!t) return { ok: false, error: "Ticket nicht gefunden" };
  const supabase = await createClient();
  const { data: msgs } = await supabase.from("ticket_messages").select("body, direction").eq("ticket_id", t.id).order("created_at");
  const para = (text: string) => ({ type: "paragraph", content: text ? [{ type: "text", text }] : [] });
  const heading = (text: string) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] });
  const lastOut = [...(msgs ?? [])].reverse().find((m) => m.direction === "outbound");
  const content = {
    type: "doc",
    content: [
      heading("Problem"),
      ...(t.description ?? t.subject).split(/\n{2,}/).map(para),
      heading("Ursache"),
      para(""),
      heading("Lösung"),
      ...(lastOut?.body ?? "").split(/\n{2,}/).map(para),
    ],
  };
  const { data, error } = await supabase
    .from("documents")
    .insert({ space: "kb", folder_id: folderId ? uuid.parse(folderId) : null, title: t.subject, content, status: "entwurf", created_by: s.id, updated_by: s.id, tags: ["aus-ticket"] })
    .select("id")
    .single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  await supabase.from("document_links").insert({ document_id: data.id, target_type: "ticket", target_id: t.id, created_by: s.id });
  return { ok: true, data: { id: data.id } };
}

// ------------------------------------------------------------------ Kanban
export async function moveTicketStatus(id: string, next: string): Promise<ActionResult> {
  return updateTicket(id, { status: status.parse(next) });
}

// ------------------------------------------------------------------ E-Mail-Eingang
export async function assignInboundEmail(emailId: string, customerId: string, contactId: string | null, ticketId: string | null): Promise<ActionResult<{ number?: number }>> {
  await assertStaff("tickets.edit");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("assign_inbound_email", {
    p_email: uuid.parse(emailId), p_customer: uuid.parse(customerId), p_contact: contactId ? uuid.parse(contactId) : null, p_ticket: ticketId ? uuid.parse(ticketId) : null,
  });
  if (error) return { ok: false, error: friendlyError(error.message) };
  refresh();
  revalidatePath("/tickets/zuordnung");
  return { ok: true, data: { number: (data as { ticket_number?: number })?.ticket_number } };
}

export async function ignoreInboundEmail(emailId: string): Promise<ActionResult> {
  await assertStaff("tickets.edit");
  const supabase = await createClient();
  const { error } = await supabase.rpc("ignore_inbound_email", { p_email: uuid.parse(emailId) });
  if (error) return { ok: false, error: friendlyError(error.message) };
  revalidatePath("/tickets/zuordnung");
  return { ok: true };
}

const simSchema = z.object({
  from_address: z.email("Ungültige Absenderadresse"),
  from_name: z.string().max(120).optional(),
  subject: z.string().trim().min(1, "Betreff fehlt").max(300),
  body_text: z.string().max(20000).default(""),
  auto_submitted: z.string().max(40).optional(),
});

export async function simulateInboundEmail(input: z.input<typeof simSchema>): Promise<ActionResult<{ result: Record<string, unknown> }>> {
  await assertStaff("tickets.edit");
  const p = simSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("simulate_inbound_email", {
    p: { ...p.data, internet_message_id: `<sim-${crypto.randomUUID()}@arca-hub.local>`, received_at: new Date().toISOString(), to: ["support@arca-it.ch"] },
  });
  if (error) return { ok: false, error: friendlyError(error.message) };
  refresh();
  revalidatePath("/tickets/zuordnung");
  return { ok: true, data: { result: data as Record<string, unknown> } };
}

export async function openTicketCount() {
  const s = await assertStaff("tickets.view");
  const supabase = await createClient();
  const { count } = await supabase.from("tickets").select("id", { count: "exact", head: true }).eq("assignee_id", s.id).in("status", OPEN_STATUSES);
  return count ?? 0;
}
