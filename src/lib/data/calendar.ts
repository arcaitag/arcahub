import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Session } from "@/lib/auth";
import { isoToZurichLocal } from "@/lib/format";

export type CalItem = {
  id: string; kind: "termin" | "ticket" | "wartung" | "meilenstein" | "frist"; title: string; date: string; time?: string; end?: string;
  href?: string; owner?: string | null; mine: boolean;
  event?: { id: string; title: string; starts_at: string; ends_at: string; all_day: boolean; customer_id: string | null; ticket_id: string | null; location: string | null; notes: string | null; user_id: string };
};

export async function calendarItems(s: Session, from: string, to: string) {
  const supabase = await createClient();
  const p = s.permissions;
  const fromTs = new Date(from + "T00:00:00Z").getTime() - 864e5;
  const toTs = new Date(to + "T23:59:59Z").getTime() + 864e5;
  const iso = (t: number) => new Date(t).toISOString();
  const [events, tickets, plans, milestones, contracts] = await Promise.all([
    supabase.from("calendar_events").select("*, profiles!calendar_events_user_id_fkey(full_name), customers(name)").lte("starts_at", iso(toTs)).gte("ends_at", iso(fromTs)).order("starts_at"),
    p.has("tickets.view") ? supabase.from("tickets").select("id, number, subject, scheduled_at, assignee_id, customers(name), assignee:profiles!tickets_assignee_id_fkey(full_name)").gte("scheduled_at", iso(fromTs)).lte("scheduled_at", iso(toTs)).is("archived_at", null).not("status", "in", "(abgeschlossen,storniert)") : { data: [] },
    p.has("maintenance.manage") || p.has("tickets.view") ? supabase.from("maintenance_plans").select("id, title, next_due, assignee_id, customers(name)").eq("is_active", true).gte("next_due", from).lte("next_due", to) : { data: [] },
    p.has("projects.view") ? supabase.from("project_tasks").select("id, title, due_date, assignee_id, project_id, projects(name)").eq("is_milestone", true).neq("status", "erledigt").gte("due_date", from).lte("due_date", to) : { data: [] },
    p.has("contracts.view") ? supabase.from("contracts").select("id, title, notice_deadline, responsible_id, customers(name)").eq("status", "aktiv").gte("notice_deadline", from).lte("notice_deadline", to) : { data: [] },
  ]);
  const items: CalItem[] = [];
  for (const e of (events.data ?? []) as unknown as (NonNullable<CalItem["event"]> & { profiles: { full_name: string } | null; customers: { name: string } | null })[]) {
    const sl = isoToZurichLocal(e.starts_at), el = isoToZurichLocal(e.ends_at);
    items.push({
      id: "e" + e.id, kind: "termin", title: e.customers ? `${e.title} · ${e.customers.name}` : e.title, date: sl.slice(0, 10), time: e.all_day ? undefined : sl.slice(11, 16), end: e.all_day ? undefined : el.slice(11, 16),
      owner: e.profiles?.full_name ?? null, mine: e.user_id === s.id,
      event: { id: e.id, title: e.title, starts_at: e.starts_at, ends_at: e.ends_at, all_day: e.all_day, customer_id: e.customer_id, ticket_id: e.ticket_id, location: e.location, notes: e.notes, user_id: e.user_id },
    });
  }
  for (const t of (tickets.data ?? []) as unknown as { id: string; number: number; subject: string; scheduled_at: string; assignee_id: string | null; customers: { name: string } | null; assignee: { full_name: string } | null }[]) {
    const l = isoToZurichLocal(t.scheduled_at);
    items.push({ id: "t" + t.id, kind: "ticket", title: `ARCA-${t.number} ${t.subject}`, date: l.slice(0, 10), time: l.slice(11, 16), href: `/tickets/${t.number}`, owner: t.assignee?.full_name ?? null, mine: t.assignee_id === s.id });
  }
  for (const m of (plans.data ?? []) as unknown as { id: string; title: string; next_due: string; assignee_id: string | null; customers: { name: string } | null }[]) {
    items.push({ id: "w" + m.id, kind: "wartung", title: `${m.title} · ${m.customers?.name ?? ""}`, date: m.next_due, href: `/wartungen?id=${m.id}`, mine: m.assignee_id === s.id });
  }
  for (const m of (milestones.data ?? []) as unknown as { id: string; title: string; due_date: string; assignee_id: string | null; project_id: string; projects: { name: string } | null }[]) {
    items.push({ id: "m" + m.id, kind: "meilenstein", title: `${m.title} · ${m.projects?.name ?? ""}`, date: m.due_date, href: `/projekte/${m.project_id}`, mine: m.assignee_id === s.id });
  }
  for (const c of (contracts.data ?? []) as unknown as { id: string; title: string; notice_deadline: string; responsible_id: string | null; customers: { name: string } | null }[]) {
    items.push({ id: "f" + c.id, kind: "frist", title: `Kündigungsfrist ${c.title} · ${c.customers?.name ?? ""}`, date: c.notice_deadline, href: `/vertraege?id=${c.id}`, mine: c.responsible_id === s.id });
  }
  return items.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""));
}
