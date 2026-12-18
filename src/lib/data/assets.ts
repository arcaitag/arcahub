import "server-only";
import { createClient } from "@/lib/supabase/server";

export type AssetRow = {
  id: string; inventory_number: string; name: string; category: string; status: string; lifecycle: string; customer_id: string; customer_name: string;
  location: string | null; user_name: string | null; manufacturer: string | null; model: string | null; serial_number: string | null;
  ip_address: string | null; mac_address: string | null; vlan: string | null; operating_system: string | null; warranty_until: string | null; updated_at: string;
};

export type AssetFilter = { q?: string; kunde?: string; kategorie?: string; status?: string; garantie?: string; archiv?: string };

const LIST_SEL =
  "id, inventory_number, name, category, status, lifecycle, customer_id, user_name, manufacturer, model, serial_number, ip_address, mac_address, vlan, operating_system, warranty_until, updated_at, customers(name), locations(name)";

export async function listAssets(f: AssetFilter) {
  const supabase = await createClient();
  let q = supabase.from("assets").select(LIST_SEL).order("customer_id").order("category").order("name").limit(2000);
  q = f.archiv === "1" ? q.not("archived_at", "is", null) : q.is("archived_at", null);
  if (f.kunde) q = q.eq("customer_id", f.kunde);
  if (f.kategorie) q = q.eq("category", f.kategorie);
  if (f.status) q = q.eq("status", f.status);
  if (f.garantie === "abgelaufen") q = q.lt("warranty_until", new Date().toISOString().slice(0, 10));
  if (f.garantie === "bald") {
    const t = new Date();
    const in90 = new Date(t.getTime() + 90 * 864e5).toISOString().slice(0, 10);
    q = q.gte("warranty_until", t.toISOString().slice(0, 10)).lte("warranty_until", in90);
  }
  const term = f.q?.trim().replace(/[%_,()\\]/g, "");
  if (term) q = q.or(`name.ilike.%${term}%,inventory_number.ilike.%${term}%,serial_number.ilike.%${term}%,user_name.ilike.%${term}%,model.ilike.%${term}%`);
  const { data } = await q;
  return ((data ?? []) as unknown as (Omit<AssetRow, "customer_name" | "location"> & { customers: { name: string } | null; locations: { name: string } | null })[])
    .map(({ customers, locations, ...a }) => ({ ...a, customer_name: customers?.name ?? "", location: locations?.name ?? null }) as AssetRow)
    .sort((x, y) => x.customer_name.localeCompare(y.customer_name, "de") || x.name.localeCompare(y.name, "de", { numeric: true }));
}

export async function getAsset(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data: a } = await supabase
    .from("assets")
    .select("*, customers(id, name, number), locations(id, name), contacts(id, first_name, last_name), parent:parent_asset_id(id, name, inventory_number)")
    .eq("id", id)
    .maybeSingle();
  if (!a) return null;
  const [tickets, docLinks, children, plans, files] = await Promise.all([
    supabase.from("ticket_assets").select("tickets(id, number, subject, status, priority, created_at)").eq("asset_id", id),
    supabase.from("document_links").select("documents(id, title, space, updated_at)").eq("target_type", "asset").eq("target_id", id),
    supabase.from("assets").select("id, name, inventory_number, category, status").eq("parent_asset_id", id).is("archived_at", null).order("name"),
    supabase.from("maintenance_plans").select("id, title, next_due, interval_unit, interval_count, is_active").contains("asset_ids", [id]).order("next_due"),
    supabase.from("files").select("id, file_name, mime_type, size_bytes, created_at").eq("asset_id", id).order("created_at", { ascending: false }),
  ]);
  const ticketList = ((tickets.data ?? []) as unknown as { tickets: { id: string; number: number; subject: string; status: string; priority: string; created_at: string } | null }[])
    .map((t) => t.tickets!)
    .filter(Boolean)
    .sort((x, y) => y.number - x.number);
  let minutes = 0;
  if (ticketList.length) {
    const { data: te } = await supabase.from("time_entries").select("duration_minutes").in("ticket_id", ticketList.map((t) => t.id));
    minutes = (te ?? []).reduce((s, r) => s + r.duration_minutes, 0);
  }
  return {
    asset: a as Record<string, unknown> & {
      id: string; inventory_number: string; name: string; category: string; status: string; lifecycle: string; customer_id: string; location_id: string | null; contact_id: string | null;
      user_name: string | null; manufacturer: string | null; model: string | null; serial_number: string | null; operating_system: string | null; cpu: string | null;
      ram_gb: number | null; storage_gb: number | null; ip_address: string | null; mac_address: string | null; vlan: string | null; purchase_date: string | null;
      warranty_until: string | null; supplier: string | null; parent_asset_id: string | null; notes: string | null; created_at: string; updated_at: string; archived_at: string | null;
      customers: { id: string; name: string; number: string } | null; locations: { id: string; name: string } | null;
      contacts: { id: string; first_name: string; last_name: string } | null; parent: { id: string; name: string; inventory_number: string } | null;
    },
    tickets: ticketList,
    docs: ((docLinks.data ?? []) as unknown as { documents: { id: string; title: string; space: string; updated_at: string } | null }[]).map((d) => d.documents!).filter(Boolean),
    children: children.data ?? [],
    plans: plans.data ?? [],
    files: files.data ?? [],
    minutes,
  };
}
