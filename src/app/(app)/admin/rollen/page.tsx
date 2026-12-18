import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app/page-header";
import { RoleMatrix } from "@/components/admin/roles";

export const metadata = { title: "Rollen und Berechtigungen" };

export default async function AdminRoles() {
  await requireStaff("admin.permissions");
  const supabase = await createClient();
  const [{ data: roles }, { data: perms }, { data: rp }, { data: profiles }] = await Promise.all([
    supabase.from("roles").select("id, key, name, description, kind, is_system").order("is_system", { ascending: false }).order("name"),
    supabase.from("permissions").select("key, label, description, category, is_financial, sort").order("sort"),
    supabase.from("role_permissions").select("role_id, permission_key"),
    supabase.from("profiles").select("role_id").eq("is_active", true),
  ]);
  const counts: Record<string, number> = {};
  for (const p of profiles ?? []) if (p.role_id) counts[p.role_id] = (counts[p.role_id] ?? 0) + 1;
  const order = ["superadmin", "geschaeftsleitung", "teamleiter", "it_mitarbeiter", "buchhaltung", "lernender", "extern", "kundenadmin", "kunde"];
  const sorted = [...(roles ?? [])].sort((a, b) => (order.indexOf(a.key) + 1 || 99) - (order.indexOf(b.key) + 1 || 99));
  return (
    <>
      <PageHeader title="Rollen und Berechtigungen" description="Rechte werden serverseitig in der Datenbank durchgesetzt. Finanzrechte sind markiert; ohne sie werden Beträge gar nicht erst ausgeliefert." />
      <RoleMatrix roles={sorted} permissions={perms ?? []} granted={(rp ?? []).map((x) => `${x.role_id}:${x.permission_key}`)} counts={counts} />
    </>
  );
}
