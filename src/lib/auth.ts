import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Permission } from "@/lib/permissions";

export type Session = {
  id: string;
  email: string;
  fullName: string;
  initials: string;
  kind: "staff" | "customer" | "pending";
  isActive: boolean;
  roleKey: string | null;
  roleName: string | null;
  jobTitle: string | null;
  customerId: string | null;
  contactId: string | null;
  theme: "light" | "dark" | "system";
  sidebarCollapsed: boolean;
  dashboardLayout: string[] | null;
  mustChangePassword: boolean;
  mfaOk: boolean;
  mfaRequired: boolean;
  permissions: Set<string>;
};

/** Liest die Sitzung einmal pro Anfrage (JWT wird serverseitig verifiziert). */
export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return null;
  const { data, error } = await supabase.rpc("session_info");
  if (error || !data) return null;
  const d = data as Record<string, unknown>;
  return {
    id: d.id as string,
    email: d.email as string,
    fullName: (d.full_name as string) || (d.email as string),
    initials: (d.initials as string) || "?",
    kind: d.kind as Session["kind"],
    isActive: !!d.is_active,
    roleKey: (d.role_key as string) ?? null,
    roleName: (d.role_name as string) ?? null,
    jobTitle: (d.job_title as string) ?? null,
    customerId: (d.customer_id as string) ?? null,
    contactId: (d.contact_id as string) ?? null,
    theme: (d.theme as Session["theme"]) ?? "system",
    sidebarCollapsed: !!d.sidebar_collapsed,
    dashboardLayout: (d.dashboard_layout as string[] | null) ?? null,
    mustChangePassword: !!d.must_change_password,
    mfaOk: !!d.mfa_ok,
    mfaRequired: !!d.mfa_required,
    permissions: new Set((d.permissions as string[]) ?? []),
  };
});

export function can(session: Session | null, perm: Permission) {
  return !!session && session.permissions.has(perm);
}

/** Für alle internen Seiten: aktive Mitarbeitende mit gültiger MFA. */
export async function requireStaff(perm?: Permission | Permission[]) {
  const s = await getSession();
  if (!s) redirect("/anmelden");
  if (s.kind === "customer") redirect("/portal");
  if (s.kind !== "staff" || !s.isActive) redirect("/kein-zugriff");
  if (!s.mfaOk) redirect("/anmelden/mfa");
  if (s.mustChangePassword) redirect("/anmelden/passwort");
  const perms = perm ? (Array.isArray(perm) ? perm : [perm]) : [];
  if (perms.length && !perms.some((p) => s.permissions.has(p))) redirect("/kein-zugriff");
  return s;
}

export async function requireCustomer() {
  const s = await getSession();
  if (!s) redirect("/anmelden");
  if (s.kind === "staff") redirect("/");
  if (s.kind !== "customer" || !s.isActive) redirect("/kein-zugriff");
  if (!s.mfaOk) redirect("/anmelden/mfa");
  if (s.mustChangePassword) redirect("/anmelden/passwort");
  return s;
}

/** Für Server Actions: wirft statt umzuleiten. */
export async function assertStaff(perm?: Permission) {
  const s = await getSession();
  if (!s || s.kind !== "staff" || !s.isActive || !s.mfaOk) throw new Error("Nicht angemeldet");
  if (perm && !s.permissions.has(perm)) throw new Error("Keine Berechtigung");
  return s;
}
