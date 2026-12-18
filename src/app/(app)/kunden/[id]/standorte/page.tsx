import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { LocationsView, type Location } from "@/components/customers/contacts";

export const metadata = { title: "Standorte" };

export default async function LocationsPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff("customers.view");
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("locations").select("id, name, street, postal_code, city, phone, notes, is_primary").eq("customer_id", id).order("is_primary", { ascending: false }).order("name");
  return <LocationsView customerId={id} locations={(data ?? []) as Location[]} canEdit={s.permissions.has("customers.manage")} />;
}
