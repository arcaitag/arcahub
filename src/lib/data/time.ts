import "server-only";
import { createClient } from "@/lib/supabase/server";

export type TimeRow = {
  id: string; user_id: string; user_name: string; user_initials: string; customer_id: string; customer_name: string; ticket_id: string | null; ticket_number: number | null; ticket_subject: string | null;
  project_id: string | null; project_name: string | null; entry_date: string; start_time: string | null; end_time: string | null; duration_minutes: number; activity: string;
  service_category_id: string | null; service_name: string | null; work_location: string; billable: boolean; travel_minutes: number; expenses_chf: number; expenses_note: string | null;
  internal_note: string | null; billing_status: string;
};

/** Zeiteinträge ohne Beträge. Ansätze und Beträge liegen in separaten Finanztabellen. */
export async function listTime(f: { userId?: string; customerId?: string; from: string; to: string; limit?: number }) {
  const supabase = await createClient();
  let q = supabase
    .from("time_entries")
    .select("id, user_id, customer_id, ticket_id, project_id, entry_date, start_time, end_time, duration_minutes, activity, service_category_id, work_location, billable, travel_minutes, expenses_chf, expenses_note, internal_note, billing_status, profiles!time_entries_user_id_fkey(full_name, initials), customers(name), tickets(number, subject), projects(name), service_categories(name)")
    .gte("entry_date", f.from)
    .lte("entry_date", f.to)
    .order("entry_date", { ascending: false })
    .order("start_time", { ascending: false, nullsFirst: false })
    .limit(f.limit ?? 2000);
  if (f.userId) q = q.eq("user_id", f.userId);
  if (f.customerId) q = q.eq("customer_id", f.customerId);
  const { data } = await q;
  type Raw = Omit<TimeRow, "user_name" | "user_initials" | "customer_name" | "ticket_number" | "ticket_subject" | "project_name" | "service_name"> & {
    profiles: { full_name: string; initials: string } | null; customers: { name: string } | null; tickets: { number: number; subject: string } | null; projects: { name: string } | null; service_categories: { name: string } | null;
  };
  return ((data ?? []) as unknown as Raw[]).map(({ profiles, customers, tickets, projects, service_categories, ...e }) => ({
    ...e, user_name: profiles?.full_name ?? "–", user_initials: profiles?.initials ?? "?", customer_name: customers?.name ?? "", ticket_number: tickets?.number ?? null,
    ticket_subject: tickets?.subject ?? null, project_name: projects?.name ?? null, service_name: service_categories?.name ?? null,
    start_time: e.start_time?.slice(0, 5) ?? null, end_time: e.end_time?.slice(0, 5) ?? null,
  })) as TimeRow[];
}
