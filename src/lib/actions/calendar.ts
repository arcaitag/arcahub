"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionResult } from "@/lib/actions/util";
import { zurichLocalToIso } from "@/lib/format";

const uuid = z.uuid();
const schema = z.object({
  title: z.string().trim().min(1, "Titel fehlt").max(200),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Datum fehlt"),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  start: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("")),
  end: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("")),
  all_day: z.boolean(),
  customer_id: uuid.nullable().optional().transform((v) => v || null),
  ticket_id: uuid.nullable().optional().transform((v) => v || null),
  location: z.string().trim().max(200).nullable().optional().transform((v) => v || null),
  notes: z.string().trim().max(2000).nullable().optional().transform((v) => v || null),
});
export type EventInput = z.input<typeof schema>;

export async function saveEvent(id: string | null, input: EventInput): Promise<ActionResult> {
  const s = await assertStaff("calendar.view");
  const p = schema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const d = p.data;
  const endDate = d.end_date || d.date;
  const starts_at = d.all_day ? zurichLocalToIso(`${d.date}T00:00`) : zurichLocalToIso(`${d.date}T${d.start || "08:00"}`);
  const ends_at = d.all_day ? zurichLocalToIso(`${endDate}T23:59`) : zurichLocalToIso(`${endDate}T${d.end || d.start || "09:00"}`);
  if (ends_at < starts_at) return { ok: false, error: "Das Ende liegt vor dem Beginn" };
  const row = { title: d.title, starts_at, ends_at, all_day: d.all_day, customer_id: d.customer_id, ticket_id: d.ticket_id, location: d.location, notes: d.notes };
  const supabase = await createClient();
  const q = id ? supabase.from("calendar_events").update(row).eq("id", uuid.parse(id)) : supabase.from("calendar_events").insert({ ...row, user_id: s.id });
  const { data, error } = await q.select("id").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  revalidatePath("/kalender");
  return { ok: true, id: data.id };
}

export async function deleteEvent(id: string): Promise<ActionResult> {
  await assertStaff("calendar.view");
  const supabase = await createClient();
  const { error } = await supabase.from("calendar_events").delete().eq("id", uuid.parse(id));
  if (error) return { ok: false, error: friendlyError(error.message) };
  revalidatePath("/kalender");
  return { ok: true };
}
