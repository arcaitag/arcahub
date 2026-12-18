import "server-only";
import { createClient } from "@/lib/supabase/server";

export type ProjectRow = {
  id: string; number: string; name: string; customer_id: string; customer_name: string; lead_id: string | null; lead_name: string | null; status: string;
  start_date: string | null; end_date: string | null; budget_hours: number | null; description: string | null;
  tasks_total: number; tasks_done: number; minutes: number; next_milestone: { title: string; due_date: string | null } | null;
  fin?: { budget_chf: number | null; fixed_price: boolean; actual_chf: number } | null;
};

export async function listProjects(opts: { customerId?: string; withFinance: boolean; status?: string }) {
  const supabase = await createClient();
  let q = supabase.from("projects").select("id, number, name, customer_id, lead_id, status, start_date, end_date, budget_hours, description, customers(name), lead:profiles!projects_lead_id_fkey(full_name)").is("archived_at", null).order("status").order("end_date", { nullsFirst: false });
  if (opts.customerId) q = q.eq("customer_id", opts.customerId);
  if (opts.status === "offen") q = q.in("status", ["geplant", "aktiv", "pausiert"]);
  else if (opts.status) q = q.eq("status", opts.status);
  const { data } = await q;
  const base = (data ?? []) as unknown as (Omit<ProjectRow, "customer_name" | "lead_name" | "tasks_total" | "tasks_done" | "minutes" | "next_milestone"> & { customers: { name: string } | null; lead: { full_name: string } | null })[];
  const ids = base.map((p) => p.id);
  const [tasks, time] = ids.length
    ? await Promise.all([
        supabase.from("project_tasks").select("project_id, status, is_milestone, title, due_date").in("project_id", ids),
        supabase.from("time_entries").select("id, project_id, duration_minutes").in("project_id", ids),
      ])
    : [{ data: [] }, { data: [] }];
  const rows: ProjectRow[] = base.map(({ customers, lead, ...p }) => {
    const t = (tasks.data ?? []).filter((x) => x.project_id === p.id);
    const ms = t.filter((x) => x.is_milestone && x.status !== "erledigt").sort((a, b) => (a.due_date ?? "9").localeCompare(b.due_date ?? "9"))[0];
    return {
      ...p, customer_name: customers?.name ?? "", lead_name: lead?.full_name ?? null,
      tasks_total: t.length, tasks_done: t.filter((x) => x.status === "erledigt").length,
      minutes: (time.data ?? []).filter((x) => x.project_id === p.id).reduce((s, x) => s + x.duration_minutes, 0),
      next_milestone: ms ? { title: ms.title, due_date: ms.due_date } : null,
    };
  });
  if (opts.withFinance && ids.length) {
    const entryIds = (time.data ?? []).map((x) => x.id);
    const [fin, amounts] = await Promise.all([
      supabase.from("project_financials").select("project_id, budget_chf, fixed_price").in("project_id", ids),
      entryIds.length ? supabase.from("time_entry_amounts").select("time_entry_id, amount_chf, travel_amount_chf").in("time_entry_id", entryIds) : { data: [] },
    ]);
    const projOfEntry = new Map((time.data ?? []).map((x) => [x.id, x.project_id]));
    const actual = new Map<string, number>();
    for (const a of amounts.data ?? []) {
      const pid = projOfEntry.get(a.time_entry_id)!;
      actual.set(pid, (actual.get(pid) ?? 0) + Number(a.amount_chf) + Number(a.travel_amount_chf));
    }
    for (const r of rows) {
      const f = (fin.data ?? []).find((x) => x.project_id === r.id);
      r.fin = { budget_chf: f?.budget_chf ?? null, fixed_price: f?.fixed_price ?? false, actual_chf: Math.round((actual.get(r.id) ?? 0) * 100) / 100 };
    }
  }
  return rows;
}

export type TaskRow = { id: string; project_id: string; parent_id: string | null; title: string; description: string | null; status: string; is_milestone: boolean; assignee_id: string | null; assignee_name: string | null; assignee_initials: string | null; due_date: string | null; estimate_hours: number | null; sort: number; completed_at: string | null };

export async function getProject(id: string, withFinance: boolean) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const list = await (async () => {
    const { data } = await supabase.from("projects").select("customer_id").eq("id", id).maybeSingle();
    if (!data) return null;
    return (await listProjects({ customerId: data.customer_id, withFinance })).find((p) => p.id === id) ?? null;
  })();
  if (!list) return null;
  const [tasks, members, tickets, time, docs] = await Promise.all([
    supabase.from("project_tasks").select("*, assignee:profiles!project_tasks_assignee_id_fkey(full_name, initials)").eq("project_id", id).order("sort").order("created_at"),
    supabase.from("project_members").select("user_id, profiles(full_name, initials)").eq("project_id", id),
    supabase.from("tickets").select("id, number, subject, status, priority").eq("project_id", id).is("archived_at", null).order("number", { ascending: false }),
    supabase.from("time_entries").select("user_id, duration_minutes, entry_date, profiles!time_entries_user_id_fkey(full_name)").eq("project_id", id),
    supabase.from("document_links").select("documents(id, title, space)").eq("target_type", "project").eq("target_id", id),
  ]);
  const byUser = new Map<string, { name: string; minutes: number }>();
  for (const t of (time.data ?? []) as unknown as { user_id: string; duration_minutes: number; profiles: { full_name: string } | null }[]) {
    const x = byUser.get(t.user_id) ?? { name: t.profiles?.full_name ?? "–", minutes: 0 };
    x.minutes += t.duration_minutes;
    byUser.set(t.user_id, x);
  }
  return {
    project: list,
    tasks: ((tasks.data ?? []) as unknown as (TaskRow & { assignee: { full_name: string; initials: string } | null })[]).map(({ assignee, ...t }) => ({ ...t, assignee_name: assignee?.full_name ?? null, assignee_initials: assignee?.initials ?? null })) as TaskRow[],
    members: ((members.data ?? []) as unknown as { user_id: string; profiles: { full_name: string; initials: string } | null }[]).map((m) => ({ id: m.user_id, name: m.profiles?.full_name ?? "–", initials: m.profiles?.initials ?? "?" })),
    tickets: tickets.data ?? [],
    timeByUser: [...byUser.values()].sort((a, b) => b.minutes - a.minutes),
    docs: ((docs.data ?? []) as unknown as { documents: { id: string; title: string; space: string } | null }[]).map((d) => d.documents!).filter(Boolean),
  };
}
