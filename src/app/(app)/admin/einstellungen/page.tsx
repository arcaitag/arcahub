import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { BillingForm, CategoriesView, CustomerTermsView, GeneralForm, RatesView, SlaView, type Billing, type Category, type General, type Sla } from "@/components/admin/settings";
import { AUDIT_ACTION, AUDIT_TABLE, auditSummary } from "@/lib/audit-labels";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Einstellungen" };

export default async function Settings({ searchParams }: { searchParams: Promise<{ bereich?: string; tabelle?: string; seite?: string }> }) {
  const s = await requireStaff(["admin.settings", "finance.rates.edit", "audit.view"]);
  const p = s.permissions;
  const sp = await searchParams;
  const tabs = [
    p.has("admin.settings") && { v: "allgemein", l: "Allgemein" },
    p.has("finance.rates.view") && { v: "ansaetze", l: "Ansätze" },
    p.has("finance.rates.view") && { v: "konditionen", l: "Kundenkonditionen" },
    p.has("finance.rates.view") && { v: "verrechnung", l: "Verrechnung" },
    p.has("admin.settings") && { v: "sla", l: "SLA" },
    p.has("admin.settings") && { v: "kategorien", l: "Ticketkategorien" },
    { v: "sicherheit", l: "Sicherheit" },
    p.has("audit.view") && { v: "protokoll", l: "Audit-Log" },
  ].filter(Boolean) as { v: string; l: string }[];
  const tab = tabs.find((t) => t.v === sp.bereich)?.v ?? tabs[0].v;
  const supabase = await createClient();

  let body: React.ReactNode = null;
  if (tab === "allgemein") {
    const { data } = await supabase.from("app_settings").select("*").single();
    body = <GeneralForm initial={data as General} canEdit={p.has("admin.settings")} />;
  } else if (tab === "ansaetze") {
    const [{ data: cats }, { data: rates }] = await Promise.all([supabase.from("service_categories").select("id, name, description, is_billable_default, is_active").order("sort"), supabase.from("service_rates").select("id, service_category_id, rate_chf, valid_from").order("valid_from", { ascending: false })]);
    const list: Category[] = (cats ?? []).map((c) => ({ ...c, rates: (rates ?? []).filter((r) => r.service_category_id === c.id) }));
    body = <RatesView categories={list} canEdit={p.has("finance.rates.edit")} />;
  } else if (tab === "konditionen") {
    const [{ data: cust }, { data: cats }, { data: rates }, { data: billing }] = await Promise.all([
      supabase.from("customers").select("id, name").eq("is_internal", false).is("archived_at", null).order("name"),
      supabase.from("service_categories").select("id, name").eq("is_active", true).order("sort"),
      supabase.from("customer_rates").select("id, customer_id, service_category_id, rate_chf, valid_from").order("valid_from", { ascending: false }),
      supabase.from("customer_billing").select("*"),
    ]);
    const catName = new Map((cats ?? []).map((c) => [c.id, c.name]));
    body = <CustomerTermsView categories={cats ?? []} canEdit={p.has("finance.rates.edit")} customers={(cust ?? []).map((c) => ({
      ...c, rates: (rates ?? []).filter((r) => r.customer_id === c.id).map((r) => ({ id: r.id, category: catName.get(r.service_category_id) ?? "", rate_chf: r.rate_chf, valid_from: r.valid_from })),
      billing: (billing ?? []).find((b) => b.customer_id === c.id) ?? null,
    }))} />;
  } else if (tab === "verrechnung") {
    const { data } = await supabase.from("billing_settings").select("vat_rate, rounding_minutes, rounding_mode, minimum_minutes, travel_rate_chf, payment_terms_days, invoice_prefix, bank_iban").single();
    body = <BillingForm initial={data as Billing} canEdit={p.has("finance.rates.edit")} />;
  } else if (tab === "sla") {
    const [{ data }, { data: cust }] = await Promise.all([supabase.from("sla_policies").select("*").order("created_at"), supabase.from("customers").select("sla_policy_id")]);
    body = <SlaView canEdit={p.has("admin.settings")} policies={(data ?? []).map((x) => ({ ...x, customers: (cust ?? []).filter((c) => c.sla_policy_id === x.id).length })) as Sla[]} />;
  } else if (tab === "kategorien") {
    const [{ data }, { data: t }] = await Promise.all([supabase.from("ticket_categories").select("id, name, is_active").order("sort"), supabase.from("tickets").select("category_id").limit(10000)]);
    body = <CategoriesView canEdit={p.has("admin.settings")} categories={(data ?? []).map((c) => ({ ...c, tickets: (t ?? []).filter((x) => x.category_id === c.id).length }))} />;
  } else if (tab === "sicherheit") {
    const items = [
      s.mfaRequired
        ? ["Zwei-Faktor-Anmeldung", "Für alle Konten zwingend (TOTP oder Microsoft-SSO). Ohne zweiten Faktor liefert die Datenbank keine Daten aus.", "aktiv"]
        : ["Zwei-Faktor-Anmeldung", "Vorbereitet, aber noch nicht verlangt. Einschalten unter Allgemein, sobald alle Mitarbeitenden einen zweiten Faktor eingerichtet haben.", "offen"],
      ["Zugriffskontrolle in der Datenbank", "Alle Tabellen sind mit Row Level Security geschützt. Finanzdaten liegen in getrennten Tabellen und werden ohne Recht nicht ausgeliefert.", "aktiv"],
      ["Sitzungen", "Sitzungscookies sind httpOnly und secure; der Browser spricht nie direkt mit der Datenbank.", "aktiv"],
      ["Keine Zugangsdaten in der Dokumentation", "Texte, die wie Passwörter oder Schlüssel aussehen, werden beim Speichern abgelehnt. Vorgesehen sind nur Verweise auf den Passwortmanager.", "aktiv"],
      ["Interne Notizen", "Interne Notizen werden nie im Kundenportal angezeigt und nie per E-Mail versendet.", "aktiv"],
      ["Exportprotokoll", "Jeder Export (CSV, Excel, PDF, Etiketten) wird im Audit-Log festgehalten.", "aktiv"],
      ["Rollenwechsel zum Testen", "Nur in der Entwicklungsumgebung verfügbar.", process.env.NODE_ENV === "production" ? "deaktiviert" : "nur Entwicklung"],
      ["Datensicherung", "Der kostenlose Supabase-Plan enthält keine automatischen Backups. Für den Produktivbetrieb wird der Pro-Plan mit täglichen Backups empfohlen.", "offen"],
    ];
    body = (
      <Card><CardHeader title="Sicherheit" description="Übersicht der aktiven Schutzmechanismen" /><CardBody>
        <ul className="divide-y divide-border">{items.map(([t, d, st]) => <li key={t} className="flex items-start gap-3 py-3"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-subtle" /><div className="flex-1"><p className="text-sm font-medium">{t}</p><p className="text-sm text-muted">{d}</p></div><Badge tone={st === "offen" ? "amber" : "green"}>{st}</Badge></li>)}</ul>
      </CardBody></Card>
    );
  } else if (tab === "protokoll") {
    const page = Math.max(0, Number(sp.seite ?? 0) || 0);
    let q = supabase.from("audit_log").select("id, table_name, record_id, action, actor_id, changed, is_financial, created_at").order("created_at", { ascending: false }).range(page * 100, page * 100 + 100);
    if (sp.tabelle && /^[a-z_]+$/.test(sp.tabelle)) q = q.eq("table_name", sp.tabelle);
    const [{ data }, { data: staff }] = await Promise.all([q, supabase.rpc("staff_directory")]);
    const names = new Map(((staff ?? []) as { id: string; full_name: string }[]).map((x) => [x.id, x.full_name]));
    const rows = (data ?? []) as { id: number; table_name: string; action: string; actor_id: string | null; changed: Record<string, unknown> | null; is_financial: boolean; created_at: string }[];
    const qs = (o: Record<string, string | number | undefined>) => "?" + new URLSearchParams(Object.entries({ bereich: "protokoll", tabelle: sp.tabelle, ...o }).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)])).toString();
    body = (
      <Card className="overflow-hidden">
        <CardHeader title="Audit-Log" description="Unveränderliches Protokoll aller Änderungen und Exporte. Finanzbezogene Einträge nur mit Finanzrecht sichtbar."
          actions={<form className="flex gap-2"><input type="hidden" name="bereich" value="protokoll" /><Select name="tabelle" defaultValue={sp.tabelle ?? ""} className="w-52"><option value="">Alle Bereiche</option>{Object.entries(AUDIT_TABLE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select><Button type="submit" size="sm">Filtern</Button></form>} />
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-surface-2 text-left text-xs text-subtle"><tr><th className="w-40 px-4 py-2 font-medium">Zeitpunkt</th><th className="w-40 px-4 py-2 font-medium">Person</th><th className="w-52 px-4 py-2 font-medium">Bereich</th><th className="px-4 py-2 font-medium">Änderung</th></tr></thead>
          <tbody className="divide-y divide-border">
            {rows.slice(0, 100).map((r) => (
              <tr key={r.id} className="align-top">
                <td className="px-4 py-2 tabular text-muted">{fmtDateTime(r.created_at)}</td>
                <td className="px-4 py-2">{r.actor_id ? names.get(r.actor_id) ?? "Ehemalige Person" : "System"}</td>
                <td className="px-4 py-2"><Badge tone={AUDIT_ACTION[r.action]?.tone ?? "gray"}>{AUDIT_ACTION[r.action]?.label ?? r.action}</Badge> <span className="ml-1 text-muted">{AUDIT_TABLE[r.table_name] ?? r.table_name}</span>{r.is_financial && <Badge tone="amber" className="ml-1">Finanzen</Badge>}</td>
                <td className="max-w-xl break-words px-4 py-2 text-muted">{r.action === "export" ? `${String((r.changed as { anzahl?: number })?.anzahl ?? "")} Einträge` : auditSummary(r.action, r.changed)}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
        <div className="flex justify-between border-t border-border px-4 py-2">
          {page > 0 ? <Button asChild size="sm" variant="ghost"><Link href={qs({ seite: page - 1 })}>Neuere</Link></Button> : <span />}
          {rows.length > 100 && <Button asChild size="sm" variant="ghost"><Link href={qs({ seite: page + 1 })}>Ältere</Link></Button>}
        </div>
      </Card>
    );
  }

  return (
    <>
      <PageHeader title="Einstellungen" description="Zentrale Einstellungen. Sichtbar ist nur, wofür Sie berechtigt sind." />
      <div className="mb-5 flex flex-wrap gap-1">
        {tabs.map((t) => <Link key={t.v} href={`/admin/einstellungen?bereich=${t.v}`} className={cn("rounded-md px-2.5 py-1 text-sm", tab === t.v ? "bg-surface-3 font-medium" : "text-muted hover:text-fg")}>{t.l}</Link>)}
      </div>
      {body}
    </>
  );
}
