"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertStaff, getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function setSidebarCollapsed(collapsed: boolean) {
  const supabase = await createClient();
  await supabase.rpc("update_my_preferences", { p_sidebar_collapsed: collapsed, p_dashboard_layout: null, p_theme: null });
}

export async function setTheme(theme: "light" | "dark" | "system") {
  if (!["light", "dark", "system"].includes(theme)) return;
  const supabase = await createClient();
  await supabase.rpc("update_my_preferences", { p_sidebar_collapsed: null, p_dashboard_layout: null, p_theme: theme });
  revalidatePath("/", "layout");
}

export type SearchHit = { kind: string; id: string; title: string; subtitle: string; href: string };

export async function globalSearch(q: string): Promise<SearchHit[]> {
  const s = await getSession();
  if (!s || s.kind !== "staff") return [];
  const query = String(q ?? "").slice(0, 100);
  if (query.trim().length < 2) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("global_search", { q: query, max_per_group: 6 });
  return ((data ?? []) as SearchHit[]).map(({ kind, id, title, subtitle, href }) => ({ kind, id, title, subtitle, href }));
}

export type NotificationItem = { id: string; kind: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };

export async function listNotifications(): Promise<NotificationItem[]> {
  await assertStaff().catch(async () => {
    const s = await getSession();
    if (!s) throw new Error("Nicht angemeldet");
  });
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("id, kind, title, body, link, read_at, created_at").order("created_at", { ascending: false }).limit(30);
  return (data ?? []) as NotificationItem[];
}

export async function markNotificationsRead(ids?: string[]) {
  const supabase = await createClient();
  let q = supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  if (ids?.length) q = q.in("id", ids);
  await q;
  revalidatePath("/", "layout");
}

// ---------------------------------------------------------------- Stoppuhr
const timerStart = z.object({
  customer_id: z.uuid().optional().nullable(),
  ticket_id: z.uuid().optional().nullable(),
  project_id: z.uuid().optional().nullable(),
  activity: z.string().max(2000).optional().nullable(),
});

export async function startTimer(input: z.infer<typeof timerStart>) {
  const s = await assertStaff("time.own");
  const data = timerStart.parse(input);
  const supabase = await createClient();
  let customer = data.customer_id ?? null;
  if (data.ticket_id && !customer) {
    const { data: t } = await supabase.from("tickets").select("customer_id").eq("id", data.ticket_id).single();
    customer = t?.customer_id ?? null;
  }
  const { error } = await supabase.from("running_timers").upsert({
    user_id: s.id, started_at: new Date().toISOString(), paused_at: null, paused_seconds: 0,
    customer_id: customer, ticket_id: data.ticket_id ?? null, project_id: data.project_id ?? null, activity: data.activity ?? null,
  });
  if (error) throw new Error("Stoppuhr konnte nicht gestartet werden");
  revalidatePath("/", "layout");
}

export async function pauseTimer() {
  const s = await assertStaff("time.own");
  const supabase = await createClient();
  const { data: t } = await supabase.from("running_timers").select("*").eq("user_id", s.id).maybeSingle();
  if (!t) return;
  if (t.paused_at) {
    const pausedFor = Math.round((Date.now() - new Date(t.paused_at).getTime()) / 1000);
    await supabase.from("running_timers").update({ paused_at: null, paused_seconds: t.paused_seconds + pausedFor }).eq("user_id", s.id);
  } else {
    await supabase.from("running_timers").update({ paused_at: new Date().toISOString() }).eq("user_id", s.id);
  }
  revalidatePath("/", "layout");
}

export async function discardTimer() {
  const s = await assertStaff("time.own");
  const supabase = await createClient();
  await supabase.from("running_timers").delete().eq("user_id", s.id);
  revalidatePath("/", "layout");
}
