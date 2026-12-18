import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ContactsView, type Contact, type Location } from "@/components/customers/contacts";

export const metadata = { title: "Ansprechpartner" };

export default async function ContactsPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff("customers.view");
  const { id } = await params;
  const supabase = await createClient();
  const [contacts, locations, portal] = await Promise.all([
    supabase.from("contacts").select("id, first_name, last_name, full_name, email, phone, mobile, job_title, location_id, is_primary, is_escalation, is_vip, notes").eq("customer_id", id).is("archived_at", null).order("is_primary", { ascending: false }).order("last_name"),
    supabase.from("locations").select("id, name, street, postal_code, city, phone, notes, is_primary").eq("customer_id", id).order("is_primary", { ascending: false }),
    s.permissions.has("admin.users") ? supabase.from("profiles").select("contact_id").eq("customer_id", id).eq("kind", "customer") : Promise.resolve({ data: [] as { contact_id: string | null }[] }),
  ]);
  const portalIds = new Set((portal.data ?? []).map((p) => p.contact_id));
  return (
    <ContactsView
      customerId={id}
      contacts={(contacts.data ?? []).map((c) => ({ ...c, has_portal: portalIds.has(c.id) })) as Contact[]}
      locations={(locations.data ?? []) as Location[]}
      canEdit={s.permissions.has("customers.manage")}
    />
  );
}
