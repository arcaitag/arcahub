import "server-only";
import { createClient } from "@/lib/supabase/server";

export type PortalContext = { customer_name: string; customer_number: string; contact_name: string | null; user_name: string; is_company_admin: boolean; can_view_reports: boolean };
export type PortalTicket = { id: string; number: number; subject: string; status: string; priority: string; created_at: string; updated_at: string; contact_name: string | null; assignee_name: string | null; category: string | null; rating: number | null };
export type PortalTicketDetail = PortalTicket & {
  description: string | null; resolved_at: string | null; rating_comment: string | null;
  messages: { id: string; direction: "inbound" | "outbound"; body: string; created_at: string; author_name: string | null }[];
  events: { event: string; field: string | null; new_value: string | null; created_at: string }[];
  files: { id: string; file_name: string; size_bytes: number; created_at: string }[];
};

/** Alle Portal-Daten laufen über SECURITY-DEFINER-Funktionen, die den Kunden aus der Sitzung ableiten. */
export async function portalContext() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_context");
  return ((Array.isArray(data) ? data[0] : data) ?? null) as PortalContext | null;
}
export async function portalTickets() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_tickets");
  return (data ?? []) as PortalTicket[];
}
export async function portalTicket(n: number) {
  if (!Number.isInteger(n) || n <= 0) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_ticket", { p_number: n });
  return (data ?? null) as PortalTicketDetail | null;
}
export async function portalCategories() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_categories");
  return (data ?? []) as { id: string; name: string }[];
}
export async function portalDocuments(q?: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_documents", { p_query: q ?? null });
  return (data ?? []) as { id: string; title: string; space: string; folder_name: string | null; updated_at: string; tags: string[] | null }[];
}
export async function portalDocument(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_document", { p_id: id });
  return (data ?? null) as { id: string; title: string; content: unknown; updated_at: string; space: string } | null;
}
export async function portalReports() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_reports");
  return (data ?? []) as { id: string; number: string; period_start: string; period_end: string; total_minutes: number; total_chf: number | null; with_amounts: boolean }[];
}
export async function portalReport(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_report", { p_id: id });
  return (data ?? null) as Record<string, unknown> | null;
}
