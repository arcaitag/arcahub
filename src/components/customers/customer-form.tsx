"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, KeyRound } from "lucide-react";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/misc";
import { Sheet } from "@/components/ui/sheet";
import { createCustomer, updateCustomer, lookupFolderTemplates, lookupSlaPolicies } from "@/lib/actions/customers";
import { lookupBase } from "@/lib/actions/lookups";

export type CustomerValues = Partial<{
  id: string; name: string; short_name: string | null; status: string; street: string | null; postal_code: string | null; city: string | null; country: string;
  phone: string | null; email: string | null; website: string | null; domains: string[]; industry: string | null; opening_hours: string | null; support_hours: string | null;
  account_manager_id: string | null; deputy_id: string | null; sla_policy_id: string | null; support_agreement: string | null; internal_notes: string | null; password_manager_ref: string | null;
}>;

export function CustomerForm({ initial, onDone, formId, readOnly }: { initial?: CustomerValues; onDone?: (id: string) => void; formId?: string; readOnly?: boolean }) {
  const router = useRouter();
  const [staff, setStaff] = React.useState<ComboOption[]>([]);
  const [templates, setTemplates] = React.useState<ComboOption[]>([]);
  const [slas, setSlas] = React.useState<ComboOption[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const v = initial ?? {};
  const isNew = !v.id;

  React.useEffect(() => {
    lookupBase().then((b) => setStaff(b.staff));
    lookupSlaPolicies().then(setSlas);
    if (isNew) lookupFolderTemplates().then(setTemplates);
  }, [isNew]);

  return (
    <form
      id={formId}
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const r = isNew ? await createCustomer(fd) : await updateCustomer(v.id!, fd);
          if (!r.ok) {
            setError(r.error);
            return;
          }
          setError(null);
          toast.success(r.message ?? (isNew ? "Kunde erstellt" : "Gespeichert"));
          if (onDone) onDone(r.id ?? v.id!);
          else router.refresh();
        });
      }}
    >
      <fieldset disabled={readOnly} className="space-y-6">
        <section className="space-y-4">
          <h3 className="text-sm font-semibold">Firma</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Firmenname" className="sm:col-span-2">
              <Input name="name" required defaultValue={v.name} />
            </Field>
            <Field label="Kurzname">
              <Input name="short_name" defaultValue={v.short_name ?? ""} />
            </Field>
            <Field label="Status">
              <Select name="status" defaultValue={v.status ?? "aktiv"}>
                <option value="aktiv">Aktiv</option>
                <option value="interessent">Interessent</option>
                <option value="inaktiv">Inaktiv</option>
              </Select>
            </Field>
            <Field label="Branche">
              <Input name="industry" defaultValue={v.industry ?? ""} />
            </Field>
            <Field label="SLA">
              <Combo name="sla_policy_id" options={slas} defaultValue={v.sla_policy_id ?? null} placeholder="Standard" />
            </Field>
          </div>
        </section>
        <section className="space-y-4">
          <h3 className="text-sm font-semibold">Adresse und Kontakt</h3>
          <div className="grid gap-4 sm:grid-cols-6">
            <Field label="Strasse" className="sm:col-span-3">
              <Input name="street" defaultValue={v.street ?? ""} />
            </Field>
            <Field label="PLZ">
              <Input name="postal_code" defaultValue={v.postal_code ?? ""} />
            </Field>
            <Field label="Ort" className="sm:col-span-2">
              <Input name="city" defaultValue={v.city ?? ""} />
            </Field>
            <Field label="Telefon" className="sm:col-span-2">
              <Input name="phone" defaultValue={v.phone ?? ""} />
            </Field>
            <Field label="E-Mail" className="sm:col-span-2">
              <Input name="email" type="email" defaultValue={v.email ?? ""} />
            </Field>
            <Field label="Website" className="sm:col-span-2">
              <Input name="website" defaultValue={v.website ?? ""} placeholder="https://" />
            </Field>
            <Field label="E-Mail-Domänen" hint="Für die automatische Zuordnung eingehender E-Mails, durch Komma getrennt" className="sm:col-span-6">
              <Input name="domains" defaultValue={(v.domains ?? []).join(", ")} placeholder="firma.ch, firma.com" />
            </Field>
            <input type="hidden" name="country" value={v.country ?? "CH"} />
          </div>
        </section>
        <section className="space-y-4">
          <h3 className="text-sm font-semibold">Betreuung</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Kundenverantwortlich">
              <Combo name="account_manager_id" options={staff} defaultValue={v.account_manager_id ?? null} placeholder="Niemand" />
            </Field>
            <Field label="Stellvertretung">
              <Combo name="deputy_id" options={staff} defaultValue={v.deputy_id ?? null} placeholder="Niemand" />
            </Field>
            <Field label="Öffnungszeiten">
              <Input name="opening_hours" defaultValue={v.opening_hours ?? ""} placeholder="Mo–Fr 08:00–17:00" />
            </Field>
            <Field label="Supportzeiten">
              <Input name="support_hours" defaultValue={v.support_hours ?? ""} />
            </Field>
            <Field label="Supportvereinbarung" className="sm:col-span-2">
              <Textarea name="support_agreement" rows={3} defaultValue={v.support_agreement ?? ""} />
            </Field>
            <Field label="Interne Notizen" hint="Nur für Mitarbeitende sichtbar" className="sm:col-span-2">
              <Textarea name="internal_notes" rows={3} defaultValue={v.internal_notes ?? ""} />
            </Field>
          </div>
        </section>
        <section className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="size-4 text-subtle" /> Zugangsdaten
          </h3>
          <Notice tone="blue">Passwörter und Zugangsdaten werden nicht in ARCA Hub gespeichert. Hinterlegen Sie hier nur den Verweis auf den Eintrag im Passwortmanager.</Notice>
          <Field label="Verweis Passwortmanager">
            <Input name="password_manager_ref" defaultValue={v.password_manager_ref ?? ""} placeholder="z. B. Tresor «Kunden / Alpenblick Hotel AG»" />
          </Field>
        </section>
        {isNew && (
          <section className="space-y-3">
            <h3 className="text-sm font-semibold">Dokumentationsstruktur</h3>
            <Field label="Ordnervorlage" hint="Legt die Ordnerstruktur und die Pflichtdokumente für die Vollständigkeit an">
              <Combo name="template_id" options={templates} placeholder="Ohne Vorlage (leer)" />
            </Field>
          </section>
        )}
        {error && <p className="rounded-md bg-[var(--tone-red-bg)] px-3 py-2 text-sm text-[var(--tone-red-fg)]">{error}</p>}
        {!formId && !readOnly && (
          <div className="flex justify-end">
            <Button type="submit" variant="primary" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />} Speichern
            </Button>
          </div>
        )}
      </fieldset>
      {formId && pending && <span className="sr-only">Speichert …</span>}
    </form>
  );
}

export function NewCustomerButton() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        Neuer Kunde
      </Button>
      <SheetLazy open={open} onOpenChange={setOpen} onDone={(id) => router.push(`/kunden/${id}`)} />
    </>
  );
}

function SheetLazy({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: (id: string) => void }) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title="Neuer Kunde"
      description="Der Kunde ist die zentrale Einheit. Tickets, Dokumentation, Geräte und Verträge werden ihm zugeordnet."
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Abbrechen
          </Button>
          <Button variant="primary" type="submit" form="new-customer">
            Kunde erstellen
          </Button>
        </>
      }
    >
      {open && <CustomerForm formId="new-customer" onDone={onDone} />}
    </Sheet>
  );
}
