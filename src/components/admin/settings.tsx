"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/sheet";
import { ConfirmDialog } from "@/components/ui/confirm";
import {
  addCustomerRate, addServiceRate, deleteCustomerRate, deleteServiceRate, saveBillingSettings, saveCustomerBilling, saveGeneral, saveServiceCategory, saveSla, saveTicketCategory,
} from "@/lib/actions/settings";
import type { ActionResult } from "@/lib/actions/util";
import { fmtChf, fmtDate, todayCH } from "@/lib/format";

const num = (s: string) => Number(String(s).replace(/'/g, "").replace(",", "."));
const optNum = (s: string) => (s.trim() === "" ? null : num(s));
function useSave() {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  return { busy, run: async (p: Promise<ActionResult>, msg = "Gespeichert") => { setBusy(true); const r = await p; setBusy(false); if (!r.ok) { toast.error(r.error); return false; } toast.success(msg); router.refresh(); return true; } };
}
const ROUND = [1, 5, 6, 10, 15, 30];
const MODES = [["auf", "Aufrunden"], ["kaufmaennisch", "Kaufmännisch"], ["ab", "Abrunden"]];

// ------------------------------------------------------------------ Allgemein
export type General = { company_name: string; company_street: string | null; company_postal_code: string | null; company_city: string | null; company_phone: string | null; company_email: string | null; support_email: string; sso_domains: string[]; doc_review_default_days: number; contract_reminder_days: number; auto_ack_enabled: boolean; auto_ack_template: string; mfa_required: boolean };
export function GeneralForm({ initial, canEdit }: { initial: General; canEdit: boolean }) {
  const [v, setV] = React.useState({ ...initial, sso: initial.sso_domains.join(", "), review: String(initial.doc_review_default_days), remind: String(initial.contract_reminder_days) });
  const { busy, run } = useSave();
  const t = (k: keyof General) => ({ value: (v[k] as string) ?? "", disabled: !canEdit, onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value }) });
  return (
    <div className="space-y-5">
      <Card><CardHeader title="Firma" description="Erscheint auf Rapporten und E-Mails" /><CardBody className="grid gap-4 sm:grid-cols-2">
        <Field label="Firmenname"><Input {...t("company_name")} /></Field>
        <Field label="Strasse"><Input {...t("company_street")} /></Field>
        <div className="grid grid-cols-[100px_1fr] gap-3"><Field label="PLZ"><Input {...t("company_postal_code")} /></Field><Field label="Ort"><Input {...t("company_city")} /></Field></div>
        <Field label="Telefon"><Input {...t("company_phone")} /></Field>
        <Field label="E-Mail allgemein"><Input type="email" {...t("company_email")} /></Field>
        <Field label="Support-Postfach" hint="Für die E-Mail-Integration (noch nicht aktiv)"><Input type="email" {...t("support_email")} /></Field>
      </CardBody></Card>
      <Card><CardHeader title="Anmeldung und Fristen" /><CardBody className="grid gap-4 sm:grid-cols-3">
        <Field label="Domänen für Single Sign-on" hint="Neue Konten aus diesen Domänen warten auf Freigabe"><Input value={v.sso} disabled={!canEdit} onChange={(e) => setV({ ...v, sso: e.target.value })} /></Field>
        <Field label="Dokumentation prüfen nach (Tage)"><Input inputMode="numeric" value={v.review} disabled={!canEdit} onChange={(e) => setV({ ...v, review: e.target.value })} /></Field>
        <Field label="Vertragserinnerung vor Kündigungsfrist (Tage)"><Input inputMode="numeric" value={v.remind} disabled={!canEdit} onChange={(e) => setV({ ...v, remind: e.target.value })} /></Field>
        <div className="sm:col-span-3"><Checkbox label="Zwei-Faktor-Anmeldung (TOTP) für alle Konten verlangen; Microsoft-SSO gilt als zweiter Faktor" checked={v.mfa_required} disabled={!canEdit} onChange={(e) => setV({ ...v, mfa_required: e.target.checked })} /></div>
      </CardBody></Card>
      <Card><CardHeader title="Eingangsbestätigung" description="Wird versendet, sobald die E-Mail-Integration freigegeben und konfiguriert ist. Platzhalter: {{ticket}}" /><CardBody className="space-y-3">
        <Checkbox label="Automatische Eingangsbestätigung senden" checked={v.auto_ack_enabled} disabled={!canEdit} onChange={(e) => setV({ ...v, auto_ack_enabled: e.target.checked })} />
        <Textarea rows={8} value={v.auto_ack_template} disabled={!canEdit} onChange={(e) => setV({ ...v, auto_ack_template: e.target.value })} />
      </CardBody></Card>
      {canEdit && <Button variant="primary" disabled={busy} onClick={() => run(saveGeneral({
        company_name: v.company_name, company_street: v.company_street || null, company_postal_code: v.company_postal_code || null, company_city: v.company_city || null,
        company_phone: v.company_phone || null, company_email: v.company_email || null, support_email: v.support_email,
        sso_domains: v.sso.split(/[,\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean), doc_review_default_days: Number(v.review), contract_reminder_days: Number(v.remind),
        auto_ack_enabled: v.auto_ack_enabled, auto_ack_template: v.auto_ack_template, mfa_required: v.mfa_required,
      }))}>Speichern</Button>}
    </div>
  );
}

// ------------------------------------------------------------------ Ansätze
export type Category = { id: string; name: string; description: string | null; is_billable_default: boolean; is_active: boolean; rates: { id: string; rate_chf: number; valid_from: string }[] };
export function RatesView({ categories, canEdit }: { categories: Category[]; canEdit: boolean }) {
  const { run } = useSave();
  const today = todayCH();
  const [add, setAdd] = React.useState<Category | null>(null);
  const [cat, setCat] = React.useState<Category | "neu" | null>(null);
  return (
    <Card className="overflow-hidden">
      <CardHeader title="Leistungsarten und Standardansätze" description="Neue Ansätze gelten ab dem gewählten Datum. Bereits erfasste Zeiten behalten ihren Ansatz."
        actions={canEdit && <Button size="sm" onClick={() => setCat("neu")}><Plus /> Leistungsart</Button>} />
      <div className="overflow-x-auto"><table className="w-full text-sm">
        <thead className="bg-surface-2 text-left text-xs text-subtle"><tr><th className="px-4 py-2 font-medium">Leistungsart</th><th className="px-4 py-2 text-right font-medium">Aktueller Ansatz</th><th className="px-4 py-2 font-medium">Verlauf</th><th className="w-40" /></tr></thead>
        <tbody className="divide-y divide-border">
          {categories.map((c) => {
            const current = c.rates.filter((r) => r.valid_from <= today).sort((a, b) => b.valid_from.localeCompare(a.valid_from))[0];
            return (
              <tr key={c.id} className="align-top">
                <td className="px-4 py-2.5"><button className="text-left font-medium hover:text-brand disabled:hover:text-fg" disabled={!canEdit} onClick={() => setCat(c)}>{c.name}</button>{!c.is_active && <Badge className="ml-1.5">inaktiv</Badge>}{!c.is_billable_default && <Badge tone="gray" className="ml-1.5">nicht verrechenbar</Badge>}{c.description && <p className="text-xs text-subtle">{c.description}</p>}</td>
                <td className="px-4 py-2.5 text-right tabular font-medium">{current ? fmtChf(current.rate_chf) : "–"}</td>
                <td className="px-4 py-2.5"><ul className="space-y-0.5 text-xs text-muted">{c.rates.map((r) => <li key={r.id} className="flex items-center gap-2"><span className="tabular">{fmtChf(r.rate_chf)} ab {fmtDate(r.valid_from)}</span>{r.valid_from > today && <Badge tone="blue">geplant</Badge>}{canEdit && r.valid_from > today && <button aria-label="Entfernen" className="text-subtle hover:text-fg" onClick={() => run(deleteServiceRate(r.id), "Entfernt")}><Trash2 className="size-3" /></button>}</li>)}</ul></td>
                <td className="px-4 py-2.5 text-right">{canEdit && <Button size="sm" variant="ghost" onClick={() => setAdd(c)}>Neuer Ansatz</Button>}</td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
      <RateModal open={!!add} title={add ? `Neuer Ansatz ${add.name}` : ""} onClose={() => setAdd(null)} onSave={(rate, from) => run(addServiceRate(add!.id, rate, from))} />
      <CategoryModal value={cat} onClose={() => setCat(null)} />
    </Card>
  );
}

function RateModal({ open, title, onClose, onSave, extra }: { open: boolean; title: string; onClose: () => void; onSave: (rate: number, from: string) => Promise<boolean>; extra?: React.ReactNode }) {
  const [rate, setRate] = React.useState("");
  const [from, setFrom] = React.useState(todayCH());
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title={title} description="Rückwirkende Ansätze ändern bereits erfasste Zeiten nicht."
      footer={<><Button variant="ghost" onClick={onClose}>Abbrechen</Button><Button variant="primary" disabled={!rate} onClick={async () => { if (await onSave(num(rate), from)) { setRate(""); onClose(); } }}>Speichern</Button></>}>
      <div className="space-y-4">{extra}<div className="grid grid-cols-2 gap-3"><Field label="Ansatz CHF pro Stunde"><Input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} /></Field><Field label="Gültig ab"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field></div></div>
    </Modal>
  );
}

function CategoryModal({ value, onClose }: { value: Category | "neu" | null; onClose: () => void }) {
  const { busy, run } = useSave();
  const c = value === "neu" ? null : value;
  const [v, setV] = React.useState({ name: "", description: "", is_billable_default: true, is_active: true });
  React.useEffect(() => { if (value) setV({ name: c?.name ?? "", description: c?.description ?? "", is_billable_default: c?.is_billable_default ?? true, is_active: c?.is_active ?? true }); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal open={!!value} onOpenChange={(o) => !o && onClose()} title={c ? "Leistungsart bearbeiten" : "Leistungsart anlegen"}
      footer={<><Button variant="ghost" onClick={onClose}>Abbrechen</Button><Button variant="primary" disabled={busy || v.name.length < 2} onClick={async () => { if (await run(saveServiceCategory(c?.id ?? null, v))) onClose(); }}>Speichern</Button></>}>
      <div className="space-y-4">
        <Field label="Name"><Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
        <Field label="Beschreibung"><Input value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></Field>
        <Checkbox label="Standardmässig verrechenbar" checked={v.is_billable_default} onChange={(e) => setV({ ...v, is_billable_default: e.target.checked })} />
        <Checkbox label="Aktiv (in der Zeiterfassung wählbar)" checked={v.is_active} onChange={(e) => setV({ ...v, is_active: e.target.checked })} />
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ Kundenkonditionen
export type CustomerTerms = { id: string; name: string; rates: { id: string; category: string; rate_chf: number; valid_from: string }[]; billing: Record<string, unknown> | null };
export function CustomerTermsView({ customers, categories, canEdit }: { customers: CustomerTerms[]; categories: { id: string; name: string }[]; canEdit: boolean }) {
  const { run } = useSave();
  const [rateFor, setRateFor] = React.useState<CustomerTerms | null>(null);
  const [catId, setCatId] = React.useState(categories[0]?.id ?? "");
  const [termsFor, setTermsFor] = React.useState<CustomerTerms | null>(null);
  return (
    <Card className="overflow-hidden">
      <CardHeader title="Kundenspezifische Konditionen" description="Abweichende Ansätze, Pauschalen, Kontingente und Rundung pro Kunde. Leere Felder übernehmen die Standardwerte." />
      <div className="overflow-x-auto"><table className="w-full text-sm">
        <thead className="bg-surface-2 text-left text-xs text-subtle"><tr><th className="px-4 py-2 font-medium">Kunde</th><th className="px-4 py-2 font-medium">Eigene Ansätze</th><th className="px-4 py-2 font-medium">Pauschale / Kontingent</th><th className="px-4 py-2 font-medium">Rundung</th><th className="w-48" /></tr></thead>
        <tbody className="divide-y divide-border">
          {customers.map((c) => {
            const b = (c.billing ?? {}) as { monthly_flat_chf?: number | null; included_hours?: number | null; rounding_minutes?: number | null; rounding_mode?: string | null; minimum_minutes?: number | null };
            return (
              <tr key={c.id} className="align-top">
                <td className="px-4 py-2.5 font-medium">{c.name}</td>
                <td className="px-4 py-2.5"><ul className="space-y-0.5 text-xs text-muted">{c.rates.map((r) => <li key={r.id} className="flex items-center gap-2">{r.category}: <span className="tabular">{fmtChf(r.rate_chf)}</span> ab {fmtDate(r.valid_from)}{canEdit && <ConfirmDialog title="Kundenansatz entfernen?" description="Bereits erfasste Zeiten behalten ihren Betrag." confirmLabel="Entfernen" destructive trigger={<button aria-label="Entfernen" className="text-subtle hover:text-fg"><Trash2 className="size-3" /></button>} onConfirm={() => run(deleteCustomerRate(r.id), "Entfernt")} />}</li>)}{!c.rates.length && <li>Standard</li>}</ul></td>
                <td className="px-4 py-2.5 text-xs text-muted">{b.monthly_flat_chf ? `${fmtChf(b.monthly_flat_chf)} / Monat` : "–"}{b.included_hours ? ` · ${b.included_hours} h inklusive` : ""}</td>
                <td className="px-4 py-2.5 text-xs text-muted">{b.rounding_minutes ? `${b.rounding_minutes} Min. ${b.rounding_mode ?? ""}` : "Standard"}{b.minimum_minutes ? ` · min. ${b.minimum_minutes} Min.` : ""}</td>
                <td className="px-4 py-2.5 text-right">{canEdit && <><Button size="sm" variant="ghost" onClick={() => setRateFor(c)}>Ansatz</Button><Button size="sm" variant="ghost" onClick={() => setTermsFor(c)}>Konditionen</Button></>}</td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
      <RateModal open={!!rateFor} title={rateFor ? `Kundenansatz ${rateFor.name}` : ""} onClose={() => setRateFor(null)} onSave={(rate, from) => run(addCustomerRate(rateFor!.id, catId, rate, from))}
        extra={<Field label="Leistungsart"><Select value={catId} onChange={(e) => setCatId(e.target.value)}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>} />
      {termsFor && <TermsModal key={termsFor.id} customer={termsFor} onClose={() => setTermsFor(null)} />}
    </Card>
  );
}

function TermsModal({ customer, onClose }: { customer: CustomerTerms; onClose: () => void }) {
  const { busy, run } = useSave();
  const b = (customer.billing ?? {}) as Record<string, string | number | boolean | null>;
  const s = (k: string) => (b[k] === null || b[k] === undefined ? "" : String(b[k]));
  const [v, setV] = React.useState({ rounding_minutes: s("rounding_minutes"), rounding_mode: s("rounding_mode"), minimum_minutes: s("minimum_minutes"), monthly_flat_chf: s("monthly_flat_chf"), included_hours: s("included_hours"), travel_flat_chf: s("travel_flat_chf"), travel_billable: b.travel_billable !== false, billing_email: s("billing_email"), notes: s("notes") });
  const f = (k: keyof typeof v) => ({ value: v[k] as string, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value }) });
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={`Konditionen ${customer.name}`} className="max-w-lg"
      footer={<><Button variant="ghost" onClick={onClose}>Abbrechen</Button><Button variant="primary" disabled={busy} onClick={async () => {
        if (await run(saveCustomerBilling(customer.id, {
          rounding_minutes: optNum(v.rounding_minutes), rounding_mode: (v.rounding_mode || null) as "auf" | null, minimum_minutes: optNum(v.minimum_minutes),
          monthly_flat_chf: optNum(v.monthly_flat_chf), included_hours: optNum(v.included_hours), travel_flat_chf: optNum(v.travel_flat_chf), travel_billable: v.travel_billable,
          billing_email: v.billing_email || null, notes: v.notes || null,
        }))) onClose();
      }}>Speichern</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Rundung"><Select {...f("rounding_minutes")}><option value="">Standard</option>{ROUND.map((r) => <option key={r} value={r}>{r} Minuten</option>)}</Select></Field>
        <Field label="Rundungsart"><Select {...f("rounding_mode")}><option value="">Standard</option>{MODES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
        <Field label="Mindestverrechnung (Min.)"><Input inputMode="numeric" {...f("minimum_minutes")} /></Field>
        <Field label="Monatspauschale CHF"><Input inputMode="decimal" {...f("monthly_flat_chf")} /></Field>
        <Field label="Inklusive Stunden pro Monat" hint="Kontingent, wird im Rapport abgezogen"><Input inputMode="decimal" {...f("included_hours")} /></Field>
        <Field label="Anfahrtspauschale CHF"><Input inputMode="decimal" {...f("travel_flat_chf")} /></Field>
        <Field label="Rechnungsadresse E-Mail" className="col-span-2"><Input type="email" {...f("billing_email")} /></Field>
        <div className="col-span-2"><Checkbox label="Reisezeit verrechnen" checked={v.travel_billable} onChange={(e) => setV({ ...v, travel_billable: e.target.checked })} /></div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ Verrechnung allgemein
export type Billing = { vat_rate: number; rounding_minutes: number; rounding_mode: string; minimum_minutes: number; travel_rate_chf: number; payment_terms_days: number; invoice_prefix: string; bank_iban: string | null };
export function BillingForm({ initial, canEdit }: { initial: Billing; canEdit: boolean }) {
  const { busy, run } = useSave();
  const [v, setV] = React.useState(Object.fromEntries(Object.entries(initial).map(([k, x]) => [k, x === null ? "" : String(x)])) as Record<keyof Billing, string>);
  const f = (k: keyof Billing) => ({ value: v[k], disabled: !canEdit, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value }) });
  return (
    <Card><CardHeader title="Verrechnung allgemein" description="Gilt für alle Kunden ohne eigene Konditionen" /><CardBody>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="MWST-Satz %"><Input inputMode="decimal" {...f("vat_rate")} /></Field>
        <Field label="Rundung"><Select {...f("rounding_minutes")}>{ROUND.map((r) => <option key={r} value={r}>{r} Minuten</option>)}</Select></Field>
        <Field label="Rundungsart"><Select {...f("rounding_mode")}>{MODES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
        <Field label="Mindestverrechnung (Min.)"><Input inputMode="numeric" {...f("minimum_minutes")} /></Field>
        <Field label="Reisezeit CHF pro Stunde"><Input inputMode="decimal" {...f("travel_rate_chf")} /></Field>
        <Field label="Zahlungsfrist (Tage)"><Input inputMode="numeric" {...f("payment_terms_days")} /></Field>
        <Field label="Präfix Rapportnummer"><Input {...f("invoice_prefix")} /></Field>
        <Field label="IBAN" className="sm:col-span-2"><Input {...f("bank_iban")} placeholder="CH.." /></Field>
      </div>
      {canEdit && <Button className="mt-4" variant="primary" disabled={busy} onClick={() => run(saveBillingSettings({
        vat_rate: num(v.vat_rate), rounding_minutes: Number(v.rounding_minutes), rounding_mode: v.rounding_mode as "auf", minimum_minutes: Number(v.minimum_minutes),
        travel_rate_chf: num(v.travel_rate_chf), payment_terms_days: Number(v.payment_terms_days), invoice_prefix: v.invoice_prefix.toUpperCase(), bank_iban: v.bank_iban.trim() || null,
      }))}>Speichern</Button>}
    </CardBody></Card>
  );
}

// ------------------------------------------------------------------ SLA
const PRIOS = [["kritisch", "Kritisch"], ["hoch", "Hoch"], ["normal", "Normal"], ["tief", "Tief"]] as const;
export type Sla = { id: string; name: string; description: string | null; response_minutes: Record<string, number>; resolution_minutes: Record<string, number>; is_default: boolean; customers: number };
const hm = (m: number) => (m >= 60 ? `${Math.round((m / 60) * 10) / 10} h`.replace(".", ",") : `${m} Min.`);
export function SlaView({ policies, canEdit }: { policies: Sla[]; canEdit: boolean }) {
  const [edit, setEdit] = React.useState<Sla | "neu" | null>(null);
  return (
    <Card className="overflow-hidden">
      <CardHeader title="SLA-Stufen" description="Reaktions- und Lösungszeiten pro Priorität (Kalenderzeit)" actions={canEdit && <Button size="sm" onClick={() => setEdit("neu")}><Plus /> SLA-Stufe</Button>} />
      <div className="overflow-x-auto"><table className="w-full text-sm">
        <thead className="bg-surface-2 text-left text-xs text-subtle"><tr><th className="px-4 py-2 font-medium">Stufe</th>{PRIOS.map(([k, l]) => <th key={k} className="px-4 py-2 font-medium">{l}</th>)}<th className="px-4 py-2 text-right font-medium">Kunden</th></tr></thead>
        <tbody className="divide-y divide-border">
          {policies.map((p) => (
            <tr key={p.id} className={canEdit ? "cursor-pointer hover:bg-surface-2" : ""} onClick={() => canEdit && setEdit(p)}>
              <td className="px-4 py-2.5 font-medium">{p.name}{p.is_default && <Badge tone="brand" className="ml-1.5">Standard</Badge>}</td>
              {PRIOS.map(([k]) => <td key={k} className="px-4 py-2.5 text-xs text-muted">Reaktion {hm(p.response_minutes[k])}<br />Lösung {hm(p.resolution_minutes[k])}</td>)}
              <td className="px-4 py-2.5 text-right tabular">{p.customers}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      {edit && <SlaModal key={edit === "neu" ? "neu" : edit.id} policy={edit === "neu" ? null : edit} onClose={() => setEdit(null)} />}
    </Card>
  );
}
function SlaModal({ policy, onClose }: { policy: Sla | null; onClose: () => void }) {
  const { busy, run } = useSave();
  const [v, setV] = React.useState({ name: policy?.name ?? "", description: policy?.description ?? "", is_default: policy?.is_default ?? false,
    r: Object.fromEntries(PRIOS.map(([k]) => [k, String(policy?.response_minutes[k] ?? 240)])), s: Object.fromEntries(PRIOS.map(([k]) => [k, String(policy?.resolution_minutes[k] ?? 2400)])) });
  const toNum = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, Number(x)])) as { kritisch: number; hoch: number; normal: number; tief: number };
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={policy ? `SLA ${policy.name}` : "SLA-Stufe anlegen"} className="max-w-lg"
      footer={<><Button variant="ghost" onClick={onClose}>Abbrechen</Button><Button variant="primary" disabled={busy || v.name.length < 2} onClick={async () => { if (await run(saveSla(policy?.id ?? null, { name: v.name, description: v.description, is_default: v.is_default, response_minutes: toNum(v.r), resolution_minutes: toNum(v.s) }))) onClose(); }}>Speichern</Button></>}>
      <div className="space-y-4">
        <Field label="Name"><Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="text-xs text-subtle"><tr><th className="text-left font-medium">Priorität</th><th className="text-left font-medium">Reaktion (Min.)</th><th className="text-left font-medium">Lösung (Min.)</th></tr></thead>
          <tbody>{PRIOS.map(([k, l]) => <tr key={k}><td className="py-1 pr-2">{l}</td><td className="py-1 pr-2"><Input inputMode="numeric" value={v.r[k]} onChange={(e) => setV({ ...v, r: { ...v.r, [k]: e.target.value } })} /></td><td className="py-1"><Input inputMode="numeric" value={v.s[k]} onChange={(e) => setV({ ...v, s: { ...v.s, [k]: e.target.value } })} /></td></tr>)}</tbody></table></div>
        <Checkbox label="Standard für neue Kunden" checked={v.is_default} onChange={(e) => setV({ ...v, is_default: e.target.checked })} />
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ Ticketkategorien
export function CategoriesView({ categories, canEdit }: { categories: { id: string; name: string; is_active: boolean; tickets: number }[]; canEdit: boolean }) {
  const { run } = useSave();
  const [name, setName] = React.useState("");
  return (
    <Card className="overflow-hidden">
      <CardHeader title="Ticketkategorien" description="Inaktive Kategorien bleiben an bestehenden Tickets erhalten" />
      <ul className="divide-y divide-border text-sm">
        {categories.map((c) => (
          <li key={c.id} className="flex items-center justify-between px-4 py-2">
            <span>{c.name}{!c.is_active && <Badge className="ml-1.5">inaktiv</Badge>}<span className="ml-2 text-xs text-subtle">{c.tickets} Tickets</span></span>
            {canEdit && <Button size="sm" variant="ghost" onClick={() => run(saveTicketCategory(c.id, { name: c.name, is_active: !c.is_active }))}>{c.is_active ? "Deaktivieren" : "Aktivieren"}</Button>}
          </li>
        ))}
      </ul>
      {canEdit && <div className="flex gap-2 border-t border-border px-4 py-3"><Input placeholder="Neue Kategorie" value={name} onChange={(e) => setName(e.target.value)} className="max-w-xs" /><Button disabled={name.trim().length < 2} onClick={async () => { if (await run(saveTicketCategory(null, { name, is_active: true }))) setName(""); }}><Plus /> Hinzufügen</Button></div>}
    </Card>
  );
}
