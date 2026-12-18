import "server-only";
import { createClient } from "@/lib/supabase/server";

export type RunningTimer = {
  started_at: string; paused_at: string | null; paused_seconds: number;
  customer_id: string | null; ticket_id: string | null; project_id: string | null; activity: string | null;
  customer_name: string | null; ticket_number: number | null; ticket_subject: string | null; project_name: string | null;
};

export async function getShellData(userId: string) {
  const supabase = await createClient();
  const [timer, unread, myOpen] = await Promise.all([
    supabase
      .from("running_timers")
      .select("started_at, paused_at, paused_seconds, customer_id, ticket_id, project_id, activity, customers(name), tickets(number, subject), projects(name)")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
    supabase.from("tickets").select("id", { count: "exact", head: true }).eq("assignee_id", userId).is("archived_at", null)
      .in("status", ["neu", "zugewiesen", "in_bearbeitung", "warten_kunde", "warten_drittanbieter", "geplant"]),
  ]);
  const t = timer.data as unknown as (RunningTimer & { customers?: { name: string }; tickets?: { number: number; subject: string }; projects?: { name: string } }) | null;
  return {
    timer: t
      ? {
          started_at: t.started_at, paused_at: t.paused_at, paused_seconds: t.paused_seconds,
          customer_id: t.customer_id, ticket_id: t.ticket_id, project_id: t.project_id, activity: t.activity,
          customer_name: t.customers?.name ?? null, ticket_number: t.tickets?.number ?? null, ticket_subject: t.tickets?.subject ?? null, project_name: t.projects?.name ?? null,
        }
      : null,
    unread: unread.count ?? 0,
    myOpenTickets: myOpen.count ?? 0,
  };
}
