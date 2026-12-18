"use server";

import { assertStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type Option = { value: string; label: string; hint?: string };

/** Auswahllisten für Formulare (RLS filtert automatisch auf zugängliche Kunden). */
export async function lookupCustomers(): Promise<Option[]> {
  await assertStaff();
  const supabase = await createClient();
  const { data } = await supabase.from("customers").select("id, name, number, is_internal").is("archived_at", null).order("is_internal", { ascending: false }).order("name");
  return (data ?? []).map((c) => ({ value: c.id, label: c.name, hint: c.number }));
}

export async function lookupCustomerRelations(customerId: string) {
  await assertStaff();
  const supabase = await createClient();
  const [contacts, locations, tickets, projects, assets] = await Promise.all([
    supabase.from("contacts").select("id, full_name, email").eq("customer_id", customerId).is("archived_at", null).order("last_name"),
    supabase.from("locations").select("id, name").eq("customer_id", customerId).order("is_primary", { ascending: false }),
    supabase.from("tickets").select("id, number, subject, status").eq("customer_id", customerId).is("archived_at", null).not("status", "in", "(abgeschlossen,storniert)").order("number", { ascending: false }).limit(100),
    supabase.from("projects").select("id, number, name").eq("customer_id", customerId).in("status", ["geplant", "aktiv", "pausiert"]).order("name"),
    supabase.from("assets").select("id, name, inventory_number, category").eq("customer_id", customerId).is("archived_at", null).order("name"),
  ]);
  return {
    contacts: (contacts.data ?? []).map((c) => ({ value: c.id, label: c.full_name, hint: c.email ?? undefined })),
    locations: (locations.data ?? []).map((l) => ({ value: l.id, label: l.name })),
    tickets: (tickets.data ?? []).map((t) => ({ value: t.id, label: `ARCA-${t.number} ${t.subject}` })),
    projects: (projects.data ?? []).map((p) => ({ value: p.id, label: `${p.number} ${p.name}` })),
    assets: (assets.data ?? []).map((a) => ({ value: a.id, label: a.name, hint: a.inventory_number })),
  };
}

export async function lookupBase() {
  await assertStaff();
  const supabase = await createClient();
  const [cats, svc, staff] = await Promise.all([
    supabase.from("ticket_categories").select("id, name").eq("is_active", true).order("sort"),
    supabase.from("service_categories").select("id, name, is_billable_default").eq("is_active", true).order("sort"),
    supabase.rpc("staff_directory"),
  ]);
  return {
    ticketCategories: (cats.data ?? []).map((c) => ({ value: c.id, label: c.name })),
    serviceCategories: (svc.data ?? []).map((c) => ({ value: c.id, label: c.name })),
    staff: ((staff.data ?? []) as { id: string; full_name: string; initials: string }[]).map((s) => ({ value: s.id, label: s.full_name, hint: s.initials })),
  };
}

/** Dokumente eines Kunden plus Wissensartikel für Verknüpfungen. */
export async function lookupDocuments(customerId: string | null): Promise<Option[]> {
  await assertStaff("docs.view");
  const supabase = await createClient();
  let q = supabase.from("documents").select("id, title, space, customers(name)").is("archived_at", null).order("title").limit(400);
  q = customerId ? q.or(`customer_id.eq.${customerId},space.eq.kb`) : q;
  const { data } = await q;
  return ((data ?? []) as unknown as { id: string; title: string; space: string; customers: { name: string } | null }[]).map((d) => ({
    value: d.id,
    label: d.title,
    hint: d.space === "kb" ? "Wissen" : d.customers?.name ?? undefined,
  }));
}

export async function lookupKbFolders(): Promise<Option[]> {
  await assertStaff("kb.view");
  const supabase = await createClient();
  const { data } = await supabase.from("doc_folders").select("id, name").eq("space", "kb").is("archived_at", null).order("name");
  return (data ?? []).map((f) => ({ value: f.id, label: f.name }));
}
