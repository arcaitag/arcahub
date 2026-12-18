import "server-only";
import { createClient } from "@/lib/supabase/server";
import { OPEN_STATUSES } from "@/lib/labels";

export type TicketFilter = {
  q?: string; kunde?: string; status?: string; prio?: string; zustaendig?: string; kategorie?: string; quelle?: string;
  sla?: string; wiedervorlage?: string; archiv?: string; projekt?: string; seite?: string;
};

export type TicketRow = {
  id: string; number: number; subject: string; status: string; priority: string; source: string;
  due_at: string | null; updated_at: string; created_at: string; follow_up_at: string | null; scheduled_at: string | null;
  customer_id: string; customer_name: string; assignee_id: string | null; assignee_name: string | null; assignee_initials: string | null;
  category_name: string | null; minutes: number; merged: boolean; archived: boolean;
};

export const PAGE_SIZE = 50;

export async function listTickets(userId: string, f: TicketFilter, opts: { limit?: number; all?: boolean } = {}) {
  const supabase = await createClient();
  let q = supabase
    .from("tickets")
    .select(
      "id, number, subject, status, priority, source, due_at, updated_at, created_at, follow_up_at, scheduled_at, customer_id, assignee_id, merged_into_id, archived_at, customers(name), assignee:profiles!tickets_assignee_id_fkey(full_name, initials), ticket_categories(name)",
      { count: "exact" },
    );

  if (f.archiv === "1") q = q.not("archived_at", "is", null);
  else q = q.is("archived_at", null);

  const st = f.status ?? "offen";
  if (st === "offen") q = q.in("status", OPEN_STATUSES);
  else if (st === "kanban") q = q.in("status", [...OPEN_STATUSES, "geloest"]);
  else if (st === "erledigt") q = q.in("status", ["geloest", "abgeschlossen", "storniert"]);
  else if (st !== "alle") q = q.eq("status", st);

  if (f.kunde) q = q.eq("customer_id", f.kunde);
  if (f.projekt) q = q.eq("project_id", f.projekt);
  if (f.prio) q = q.eq("priority", f.prio);
  if (f.kategorie) q = q.eq("category_id", f.kategorie);
  if (f.quelle) q = q.eq("source", f.quelle);
  if (f.zustaendig === "ich") q = q.eq("assignee_id", userId);
  else if (f.zustaendig === "keiner") q = q.is("assignee_id", null);
  else if (f.zustaendig && /^[0-9a-f-]{36}$/.test(f.zustaendig)) q = q.eq("assignee_id", f.zustaendig);
  if (f.sla === "ueberschritten") q = q.lt("due_at", new Date().toISOString()).in("status", OPEN_STATUSES);
  if (f.sla === "gefaehrdet") q = q.gte("due_at", new Date().toISOString()).lt("due_at", new Date(Date.now() + 4 * 36e5).toISOString()).in("status", OPEN_STATUSES);
  if (f.wiedervorlage === "faellig") q = q.lte("follow_up_at", new Date().toISOString()).not("status", "in", "(abgeschlossen,storniert)");
  if (f.wiedervorlage === "alle") q = q.not("follow_up_at", "is", null);
  if (f.q?.trim()) {
    const term = f.q.trim().slice(0, 100);
    const num = Number(term.replace(/^arca-?/i, ""));
    const safe = term.replace(/[%,()]/g, " ");
    q = Number.isInteger(num) && num > 0 ? q.or(`number.eq.${num},subject.ilike.%${safe}%`) : q.or(`subject.ilike.%${safe}%,description.ilike.%${safe}%`);
  }

  const page = Math.max(1, Number(f.seite ?? 1) || 1);
  const limit = opts.limit ?? PAGE_SIZE;
  q = q.order("updated_at", { ascending: false });
  if (!opts.all) q = q.range((page - 1) * limit, page * limit - 1);
  else q = q.limit(500);

  const { data, count, error } = await q;
  if (error) throw new Error("Tickets konnten nicht geladen werden");
  const rows = (data ?? []) as unknown as (Record<string, unknown> & {
    id: string; customers: { name: string } | null; assignee: { full_name: string; initials: string } | null; ticket_categories: { name: string } | null;
  })[];

  // Aufwand pro Ticket (nur Minuten, keine Beträge)
  const ids = rows.map((r) => r.id);
  const minutes = new Map<string, number>();
  if (ids.length) {
    const { data: te } = await supabase.from("time_entries").select("ticket_id, duration_minutes").in("ticket_id", ids);
    for (const e of te ?? []) minutes.set(e.ticket_id!, (minutes.get(e.ticket_id!) ?? 0) + e.duration_minutes);
  }

  const items: TicketRow[] = rows.map((r) => ({
    id: r.id, number: r.number as number, subject: r.subject as string, status: r.status as string, priority: r.priority as string, source: r.source as string,
    due_at: r.due_at as string | null, updated_at: r.updated_at as string, created_at: r.created_at as string, follow_up_at: r.follow_up_at as string | null,
    scheduled_at: r.scheduled_at as string | null, customer_id: r.customer_id as string, customer_name: r.customers?.name ?? "–",
    assignee_id: r.assignee_id as string | null, assignee_name: r.assignee?.full_name ?? null, assignee_initials: r.assignee?.initials ?? null,
    category_name: r.ticket_categories?.name ?? null, minutes: minutes.get(r.id) ?? 0, merged: !!r.merged_into_id, archived: !!r.archived_at,
  }));
  return { items, total: count ?? items.length, page, pageSize: limit };
}

export async function ticketFilterOptions(userId: string) {
  const supabase = await createClient();
  const [customers, cats, staff, saved] = await Promise.all([
    supabase.from("customers").select("id, name").is("archived_at", null).order("name"),
    supabase.from("ticket_categories").select("id, name").eq("is_active", true).order("sort"),
    supabase.rpc("staff_directory"),
    supabase.from("saved_filters").select("id, name, filter").eq("user_id", userId).eq("module", "tickets").order("name"),
  ]);
  return {
    customers: (customers.data ?? []).map((c) => ({ value: c.id, label: c.name })),
    categories: (cats.data ?? []).map((c) => ({ value: c.id, label: c.name })),
    staff: ((staff.data ?? []) as { id: string; full_name: string; initials: string }[]).map((s) => ({ value: s.id, label: s.full_name, hint: s.initials })),
    saved: (saved.data ?? []) as { id: string; name: string; filter: Record<string, string> }[],
  };
}

export async function getTicketDetail(number: number) {
  const supabase = await createClient();
  const { data: t } = await supabase
    .from("tickets")
    .select(
      "*, customers(id, name, number, phone, password_manager_ref, is_internal), contacts(id, full_name, email, phone, mobile), locations(id, name, street, postal_code, city), ticket_categories(id, name), projects:projects!tickets_project_fk(id, number, name), sla_policies(name), parent:parent_id(id, number, subject), merged:merged_into_id(number)",
    )
    .eq("number", number)
    .maybeSingle();
  if (!t) return null;
  const id = t.id as string;
  const [messages, notes, events, checklist, subtasks, assets, docs, files, time, participants, templates, staff] = await Promise.all([
    supabase.from("ticket_messages").select("id, author_id, author_name, author_email, direction, channel, body, email_status, created_at").eq("ticket_id", id).order("created_at"),
    supabase.from("ticket_notes").select("id, author_id, body, mentions, created_at").eq("ticket_id", id).order("created_at"),
    supabase.from("ticket_events").select("id, actor_id, event, field, old_value, new_value, created_at").eq("ticket_id", id).order("created_at"),
    supabase.from("ticket_checklist_items").select("id, label, is_done, done_at, sort").eq("ticket_id", id).order("sort"),
    supabase.from("tickets").select("id, number, subject, status, assignee_id").eq("parent_id", id).order("number"),
    supabase.from("ticket_assets").select("assets(id, name, inventory_number, category, ip_address, status)").eq("ticket_id", id),
    supabase.from("document_links").select("documents(id, title, space, customer_id)").eq("target_type", "ticket").eq("target_id", id),
    supabase.from("files").select("id, file_name, mime_type, size_bytes, is_internal, created_at, uploaded_by").eq("ticket_id", id).order("created_at"),
    supabase.from("time_entries").select("id, user_id, entry_date, duration_minutes, activity, billable, billing_status, service_category_id, work_location, start_time, end_time, travel_minutes, expenses_chf, expenses_note, internal_note, customer_id, project_id, ticket_id, service_categories(name)").eq("ticket_id", id).order("entry_date", { ascending: false }),
    supabase.from("ticket_participants").select("user_id").eq("ticket_id", id),
    supabase.from("reply_templates").select("id, name, body, is_internal").order("name"),
    supabase.rpc("staff_directory"),
  ]);
  return {
    ticket: t as Record<string, unknown> & {
      id: string; number: number; subject: string; description: string | null; status: string; priority: string; source: string; customer_id: string;
      contact_id: string | null; location_id: string | null; assignee_id: string | null; category_id: string | null; project_id: string | null;
      due_at: string | null; response_due_at: string | null; first_response_at: string | null; resolved_at: string | null; follow_up_at: string | null; follow_up_note: string | null;
      scheduled_at: string | null; rating: number | null; rating_comment: string | null; created_at: string; updated_at: string; archived_at: string | null; requester_email: string | null;
      customers: { id: string; name: string; number: string; phone: string | null; password_manager_ref: string | null; is_internal: boolean };
      contacts: { id: string; full_name: string; email: string | null; phone: string | null; mobile: string | null } | null;
      locations: { id: string; name: string; street: string | null; postal_code: string | null; city: string | null } | null;
      ticket_categories: { id: string; name: string } | null; projects: { id: string; number: string; name: string } | null; sla_policies: { name: string } | null;
      parent: { id: string; number: number; subject: string } | null; merged: { number: number } | null;
    },
    messages: messages.data ?? [],
    notes: notes.data ?? [],
    events: events.data ?? [],
    checklist: checklist.data ?? [],
    subtasks: subtasks.data ?? [],
    assets: ((assets.data ?? []) as unknown as { assets: { id: string; name: string; inventory_number: string; category: string; ip_address: string | null; status: string } | null }[]).map((a) => a.assets!).filter(Boolean),
    docs: ((docs.data ?? []) as unknown as { documents: { id: string; title: string; space: string; customer_id: string | null } | null }[]).map((d) => d.documents!).filter(Boolean),
    files: files.data ?? [],
    time: (time.data ?? []) as unknown as (Record<string, unknown> & { id: string; user_id: string; entry_date: string; duration_minutes: number; activity: string; billable: boolean; billing_status: string; service_categories: { name: string } | null })[],
    participants: (participants.data ?? []).map((p) => p.user_id as string),
    templates: templates.data ?? [],
    staff: (staff.data ?? []) as { id: string; full_name: string; initials: string }[],
  };
}
