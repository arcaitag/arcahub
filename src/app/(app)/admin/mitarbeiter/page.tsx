import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app/page-header";
import { UsersView, type AdminUser } from "@/components/admin/users";

export const metadata = { title: "Mitarbeiter" };

export default async function AdminUsers({ searchParams }: { searchParams: Promise<{ ansicht?: string }> }) {
  const s = await requireStaff("admin.users");
  const view = (await searchParams).ansicht === "portal" ? "portal" : "staff";
  const canPerms = s.permissions.has("admin.permissions");
  const supabase = await createClient();
  const [{ data: users }, { data: roles }, { data: perms }, { data: customers }, overrides, access] = await Promise.all([
    supabase.from("profiles").select("id, kind, email, full_name, initials, job_title, phone, role_id, is_active, restrict_customers, weekly_hours, customer_id, last_seen_at, created_at, must_change_password, customers!profiles_customer_fk(name)").order("full_name"),
    supabase.from("roles").select("id, key, name, kind, is_system").order("name"),
    supabase.from("permissions").select("key, label, category, is_financial, sort").order("sort"),
    supabase.from("customers").select("id, name, is_internal").is("archived_at", null).order("name"),
    canPerms ? supabase.from("user_permission_overrides").select("user_id, permission_key, granted") : Promise.resolve({ data: [] }),
    canPerms ? supabase.from("user_customer_access").select("user_id, customer_id") : Promise.resolve({ data: [] }),
  ]);
  const ov = (overrides.data ?? []) as { user_id: string; permission_key: string; granted: boolean }[];
  const ac = (access.data ?? []) as { user_id: string; customer_id: string }[];
  const list = ((users ?? []) as unknown as (Omit<AdminUser, "overrides" | "customer_ids" | "customer_name"> & { customers: { name: string } | null })[]).map(({ customers: c, ...u }) => ({
    ...u, customer_name: c?.name ?? null,
    overrides: Object.fromEntries(ov.filter((o) => o.user_id === u.id).map((o) => [o.permission_key, o.granted])),
    customer_ids: ac.filter((a) => a.user_id === u.id).map((a) => a.customer_id),
  }));
  return (
    <>
      <PageHeader title="Mitarbeiter und Benutzer" description="Konten anlegen, Rollen zuweisen, Kundenzugriff einschränken. Neue Konten erhalten keine Finanzrechte, solange keine Finanzrolle zugewiesen wird." />
      <UsersView view={view} users={list.filter((u) => (view === "portal" ? u.kind === "customer" : u.kind !== "customer"))} roles={roles ?? []} permissions={perms ?? []}
        customers={customers ?? []} selfId={s.id} canPerms={canPerms} />
    </>
  );
}
