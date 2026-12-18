import type { Permission } from "@/lib/permissions";

export type NavItem = { href: string; label: string; icon: string; perm?: Permission | Permission[]; badge?: "tickets" };
export type NavSection = { label: string; items: NavItem[] };

/** Navigation. Einträge ohne Berechtigung werden vollständig ausgeblendet (serverseitig gefiltert). */
export const NAV: NavSection[] = [
  {
    label: "Arbeitsbereich",
    items: [
      { href: "/", label: "Dashboard", icon: "LayoutDashboard" },
      { href: "/tickets", label: "Tickets", icon: "Ticket", perm: "tickets.view", badge: "tickets" },
      { href: "/kunden", label: "Kunden", icon: "Building2", perm: "customers.view" },
      { href: "/zeiterfassung", label: "Zeiterfassung", icon: "Clock", perm: "time.own" },
      { href: "/projekte", label: "Projekte", icon: "FolderKanban", perm: "projects.view" },
      { href: "/kalender", label: "Kalender", icon: "CalendarDays", perm: "calendar.view" },
    ],
  },
  {
    label: "Wissen und Infrastruktur",
    items: [
      { href: "/dokumentation", label: "Dokumentation", icon: "FileText", perm: "docs.view" },
      { href: "/wissen", label: "Wissensdatenbank", icon: "BookOpen", perm: "kb.view" },
      { href: "/inventar", label: "Inventar", icon: "Monitor", perm: "assets.view" },
      { href: "/wartungen", label: "Wartungen", icon: "Wrench", perm: ["maintenance.manage", "tickets.view"] },
    ],
  },
  {
    label: "Geschäftsverwaltung",
    items: [
      { href: "/vertraege", label: "Verträge", icon: "FileSignature", perm: "contracts.view" },
      { href: "/lizenzen", label: "Lizenzen", icon: "KeyRound", perm: "contracts.view" },
      { href: "/verrechnung", label: "Verrechnung", icon: "Receipt", perm: "finance.billing" },
      { href: "/auswertungen", label: "Auswertungen", icon: "BarChart3", perm: ["reports.view", "finance.reports"] },
    ],
  },
  {
    label: "Administration",
    items: [
      { href: "/admin/mitarbeiter", label: "Mitarbeiter", icon: "Users", perm: "admin.users" },
      { href: "/admin/rollen", label: "Rollen und Berechtigungen", icon: "ShieldCheck", perm: "admin.permissions" },
      { href: "/admin/vorlagen", label: "Vorlagen", icon: "LayoutTemplate", perm: "admin.templates" },
      { href: "/admin/automatisierungen", label: "Automatisierungen", icon: "Workflow", perm: "admin.automations" },
      { href: "/admin/integrationen", label: "Integrationen", icon: "Plug", perm: "admin.integrations" },
      { href: "/admin/einstellungen", label: "Einstellungen", icon: "Settings", perm: ["admin.settings", "finance.rates.edit", "audit.view"] },
    ],
  },
];

export function visibleNav(perms: Set<string>): NavSection[] {
  return NAV.map((s) => ({
    ...s,
    items: s.items.filter((i) => !i.perm || (Array.isArray(i.perm) ? i.perm.some((p) => perms.has(p)) : perms.has(i.perm))),
  })).filter((s) => s.items.length > 0);
}
