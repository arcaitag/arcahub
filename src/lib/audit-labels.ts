export const AUDIT_TABLE: Record<string, string> = {
  customers: "Kunde", locations: "Standort", contacts: "Ansprechpartner", tickets: "Ticket", time_entries: "Zeiteintrag", documents: "Dokument",
  doc_folders: "Ordner", assets: "Inventar", projects: "Projekt", project_tasks: "Projektaufgabe", maintenance_plans: "Wartungsplan", contracts: "Vertrag",
  licenses: "Lizenz", profiles: "Benutzer", roles: "Rolle", role_permissions: "Rollenrecht", user_permission_overrides: "Benutzerrecht",
  user_customer_access: "Kundenzugriff", integrations: "Integration", app_settings: "Einstellung", files: "Datei", service_rates: "Ansatz",
  customer_rates: "Kundenansatz", customer_billing: "Verrechnungseinstellung", billing_settings: "Verrechnung allgemein", invoices: "Rapport",
  invoice_corrections: "Rapportkorrektur", contract_financials: "Vertragsbetrag", license_financials: "Lizenzbetrag", project_financials: "Projektbudget",
  export: "Export",
};
export const AUDIT_ACTION: Record<string, { label: string; tone: "green" | "blue" | "red" | "gray" }> = {
  insert: { label: "Erstellt", tone: "green" }, update: { label: "Geändert", tone: "blue" }, delete: { label: "Gelöscht", tone: "red" }, export: { label: "Export", tone: "gray" },
};
const FIELD: Record<string, string> = {
  billing_status: "Verrechnungsstatus", status: "Status", priority: "Priorität", assignee_id: "Zuständig", title: "Titel", name: "Name", subject: "Betreff",
  duration_minutes: "Dauer (Min.)", activity: "Tätigkeit", entry_date: "Datum", billable: "Verrechenbar", due_date: "Fällig", archived_at: "Archiviert",
  email: "E-Mail", phone: "Telefon", street: "Strasse", city: "Ort", postal_code: "PLZ", is_active: "Aktiv", role_id: "Rolle", category_id: "Kategorie",
};
const HIDDEN = new Set(["id", "created_at", "updated_at", "search", "content", "content_text", "customer_id"]);

/** Kurze, lesbare Zusammenfassung einer Änderung. */
export function auditSummary(action: string, changed: Record<string, unknown> | null) {
  if (!changed) return "";
  if (action === "update") {
    return Object.entries(changed).filter(([k]) => !HIDDEN.has(k)).slice(0, 6).map(([k, v]) => {
      const x = v as { alt?: unknown; neu?: unknown };
      const f = (y: unknown) => (y === null || y === undefined || y === "" ? "leer" : typeof y === "object" ? "…" : String(y).slice(0, 60));
      return `${FIELD[k] ?? k}: ${f(x?.alt)} → ${f(x?.neu)}`;
    }).join(" · ");
  }
  const c = changed as Record<string, unknown>;
  return String(c.name ?? c.title ?? c.subject ?? c.file_name ?? c.full_name ?? c.activity ?? c.number ?? c.kind ?? "").slice(0, 120);
}
