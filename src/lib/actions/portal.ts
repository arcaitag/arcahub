"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { safeFileName, validateFile } from "@/lib/server/files";
import { friendlyError, type ActionResult } from "@/lib/actions/util";

async function assertCustomer() {
  const s = await getSession();
  if (!s || s.kind !== "customer" || !s.isActive || !s.mfaOk || s.mustChangePassword) throw new Error("Nicht angemeldet");
  return s;
}

async function attach(n: number, files: File[]) {
  const supabase = await createClient();
  const errors: string[] = [];
  if (!files.length) return errors;
  const { data } = await supabase.rpc("portal_ticket_id_for_upload", { p_number: n });
  const t = (Array.isArray(data) ? data[0] : data) as { ticket_id: string; customer_id: string } | undefined;
  if (!t) return ["Ticket nicht gefunden"];
  for (const f of files.slice(0, 10)) {
    const v = await validateFile(f);
    if (!v.ok) { errors.push(v.error); continue; }
    const path = `${t.customer_id}/portal/${crypto.randomUUID()}-${safeFileName(f.name)}`;
    const up = await supabase.storage.from("arca-files").upload(path, f, { contentType: v.mime, upsert: false });
    if (up.error) { errors.push(`${f.name}: Upload fehlgeschlagen`); continue; }
    const { error } = await supabase.rpc("portal_register_file", { p_number: n, p_path: path, p_name: f.name, p_mime: v.mime, p_size: f.size });
    if (error) { await supabase.storage.from("arca-files").remove([path]); errors.push(`${f.name}: ${friendlyError(error.message)}`); }
  }
  return errors;
}
const filesOf = (fd: FormData) => fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);

export async function portalCreateTicket(fd: FormData): Promise<ActionResult> {
  await assertCustomer();
  const p = z.object({
    subject: z.string().trim().min(3, "Betreff ist zu kurz").max(300),
    description: z.string().trim().min(5, "Bitte beschreiben Sie das Anliegen").max(20000),
    priority: z.enum(["tief", "normal", "hoch"]),
    category: z.uuid().nullable(),
  }).safeParse({ subject: fd.get("subject"), description: fd.get("description"), priority: fd.get("priority") ?? "normal", category: fd.get("category") || null });
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Ungültige Angaben" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_create_ticket", { p_subject: p.data.subject, p_description: p.data.description, p_priority: p.data.priority, p_category: p.data.category });
  if (error) return { ok: false, error: friendlyError(error.message) };
  const errors = await attach(data as number, filesOf(fd));
  revalidatePath("/portal", "layout");
  return { ok: true, id: String(data), message: errors.length ? `Ticket erstellt, aber: ${errors.join(", ")}` : undefined };
}

export async function portalReply(n: number, fd: FormData): Promise<ActionResult> {
  await assertCustomer();
  const body = z.string().trim().max(20000).parse(fd.get("body") ?? "");
  const files = filesOf(fd);
  if (!body && !files.length) return { ok: false, error: "Nachricht ist leer" };
  const supabase = await createClient();
  if (body) {
    const { error } = await supabase.rpc("portal_reply", { p_number: z.number().int().positive().parse(n), p_body: body });
    if (error) return { ok: false, error: friendlyError(error.message) };
  }
  const errors = await attach(n, files);
  revalidatePath(`/portal/tickets/${n}`);
  if (errors.length) return { ok: false, error: errors.join(", ") };
  return { ok: true };
}

export async function portalReopen(n: number, reason: string): Promise<ActionResult> {
  await assertCustomer();
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_reopen", { p_number: z.number().int().positive().parse(n), p_reason: z.string().max(2000).parse(reason) });
  if (error) return { ok: false, error: friendlyError(error.message) };
  revalidatePath(`/portal/tickets/${n}`);
  return { ok: true };
}

export async function portalRate(n: number, rating: number, comment: string): Promise<ActionResult> {
  await assertCustomer();
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_rate", { p_number: z.number().int().positive().parse(n), p_rating: z.number().int().min(1).max(5).parse(rating), p_comment: z.string().max(2000).parse(comment) });
  if (error) return { ok: false, error: friendlyError(error.message) };
  revalidatePath(`/portal/tickets/${n}`);
  return { ok: true };
}
