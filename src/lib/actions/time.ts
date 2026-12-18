"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { todayCH } from "@/lib/format";

export type ActionResult = { ok: true; id?: string; message?: string } | { ok: false; error: string };

const optUuid = z.preprocess((v) => (v === "" || v === null ? undefined : v), z.uuid().optional());
const timeStr = z.preprocess((v) => (v === "" || v === null ? undefined : v), z.string().regex(/^\d{2}:\d{2}$/).optional());

const entrySchema = z.object({
  id: optUuid,
  user_id: optUuid,
  customer_id: z.uuid({ message: "Bitte einen Kunden wählen" }),
  ticket_id: optUuid,
  project_id: optUuid,
  entry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ungültiges Datum"),
  start_time: timeStr,
  end_time: timeStr,
  duration_minutes: z.coerce.number().int().min(1, "Dauer fehlt").max(1440),
  activity: z.string().trim().min(2, "Bitte die Tätigkeit beschreiben").max(2000),
  service_category_id: z.uuid({ message: "Bitte eine Leistungskategorie wählen" }),
  work_location: z.enum(["remote", "vor_ort", "intern"]),
  billable: z.coerce.boolean(),
  travel_minutes: z.coerce.number().int().min(0).max(600).default(0),
  expenses_chf: z.coerce.number().min(0).max(100000).default(0),
  expenses_note: z.string().max(500).optional().nullable(),
  internal_note: z.string().max(2000).optional().nullable(),
});

/** Dauer-Eingabe: "1:30" = 90 Min, "1.5"/"1,5"/"1.5h" = 90 Min, "2h" = 120 Min, "45" / "45m" = 45 Min */
function parseDuration(raw: FormDataEntryValue | null) {
  const s = String(raw ?? "").trim().toLowerCase().replace(",", ".").replace(/\s/g, "");
  if (!s) return undefined;
  let m = s.match(/^(\d+):(\d{1,2})$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = s.match(/^(\d+(?:\.\d+)?)h$/);
  if (m) return Math.round(Number(m[1]) * 60);
  m = s.match(/^(\d+\.\d+)$/);
  if (m) return Math.round(Number(m[1]) * 60);
  m = s.match(/^(\d+)(?:m|min)?$/);
  if (m) return Number(m[1]);
  return undefined;
}

function fromForm(fd: FormData) {
  const start = String(fd.get("start_time") ?? "");
  const end = String(fd.get("end_time") ?? "");
  let duration = parseDuration(fd.get("duration"));
  if ((!duration || duration <= 0) && /^\d{2}:\d{2}$/.test(start) && /^\d{2}:\d{2}$/.test(end)) {
    const [sh, sm] = start.split(":").map(Number);
    const [eh, em] = end.split(":").map(Number);
    duration = eh * 60 + em - (sh * 60 + sm);
  }
  return {
    id: fd.get("id"),
    user_id: fd.get("user_id"),
    customer_id: fd.get("customer_id"),
    ticket_id: fd.get("ticket_id"),
    project_id: fd.get("project_id"),
    entry_date: fd.get("entry_date") || todayCH(),
    start_time: start,
    end_time: end,
    duration_minutes: duration,
    activity: fd.get("activity"),
    service_category_id: fd.get("service_category_id"),
    work_location: fd.get("work_location") || "remote",
    billable: fd.get("billable") === "on" || fd.get("billable") === "true",
    travel_minutes: parseDuration(fd.get("travel")) ?? 0,
    expenses_chf: String(fd.get("expenses_chf") ?? "0").replace(",", ".") || 0,
    expenses_note: fd.get("expenses_note") || null,
    internal_note: fd.get("internal_note") || null,
  };
}

export async function saveTimeEntry(_: unknown, fd: FormData): Promise<ActionResult> {
  const s = await assertStaff("time.own");
  const parsed = entrySchema.safeParse(fromForm(fd));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { id, user_id, ...rest } = parsed.data;
  const supabase = await createClient();
  const row = { ...rest, ticket_id: rest.ticket_id ?? null, project_id: rest.project_id ?? null, start_time: rest.start_time ?? null, end_time: rest.end_time ?? null };
  const res = id
    ? await supabase.from("time_entries").update(row).eq("id", id).select("id").single()
    : await supabase.from("time_entries").insert({ ...row, user_id: user_id && s.permissions.has("time.others.edit") ? user_id : s.id }).select("id").single();
  if (res.error) return { ok: false, error: friendly(res.error.message) };
  if (fd.get("from_timer") === "1") await supabase.from("running_timers").delete().eq("user_id", s.id);
  revalidatePath("/", "layout");
  return { ok: true, id: res.data.id, message: "Zeit erfasst" };
}

export async function deleteTimeEntry(id: string): Promise<ActionResult> {
  await assertStaff("time.own");
  const supabase = await createClient();
  const { error, count } = await supabase.from("time_entries").delete({ count: "exact" }).eq("id", id);
  if (error) return { ok: false, error: friendly(error.message) };
  if (!count) return { ok: false, error: "Eintrag nicht gefunden oder keine Berechtigung" };
  revalidatePath("/", "layout");
  return { ok: true };
}

function friendly(msg: string) {
  if (/row-level security|permission/i.test(msg)) return "Keine Berechtigung für diese Aktion";
  return msg.replace(/^.*?ERROR:\s*/, "");
}
