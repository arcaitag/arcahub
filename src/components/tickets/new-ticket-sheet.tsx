"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Paperclip, X } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { createTicket } from "@/lib/actions/tickets";
import { lookupBase, lookupCustomerRelations, lookupCustomers } from "@/lib/actions/lookups";
import { PRIORITY, PRIORITY_ORDER } from "@/lib/labels";

type Rel = Awaited<ReturnType<typeof lookupCustomerRelations>>;

export function NewTicketSheet({ open, onOpenChange, defaults }: { open: boolean; onOpenChange: (o: boolean) => void; defaults?: { customer_id?: string; parent_id?: string; project_id?: string; subject?: string; asset_ids?: string[] } }) {
  const router = useRouter();
  const [customers, setCustomers] = React.useState<ComboOption[]>([]);
  const [base, setBase] = React.useState<Awaited<ReturnType<typeof lookupBase>> | null>(null);
  const [rel, setRel] = React.useState<Rel | null>(null);
  const [customer, setCustomer] = React.useState<string | null>(defaults?.customer_id ?? null);
  const [assets, setAssets] = React.useState<string[]>([]);
  const [files, setFiles] = React.useState<File[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const formRef = React.useRef<HTMLFormElement>(null);

  React.useEffect(() => {
    if (!open) return;
    setError(null);
    setFiles([]);
    setAssets(defaults?.asset_ids ?? []);
    setCustomer(defaults?.customer_id ?? null);
    lookupCustomers().then(setCustomers);
    lookupBase().then(setBase);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaults?.customer_id]);

  React.useEffect(() => {
    setRel(null);
    if (customer) lookupCustomerRelations(customer).then(setRel);
  }, [customer]);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    for (const a of assets) fd.append("asset_ids", a);
    for (const f of files) fd.append("files", f);
    start(async () => {
      const r = await createTicket(fd);
      if (!r.ok) return setError(r.error);
      toast.success(`Ticket ARCA-${r.data!.number} erstellt`);
      onOpenChange(false);
      router.push(`/tickets/${r.data!.number}`);
    });
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={defaults?.parent_id ? "Unteraufgabe erstellen" : "Neues Ticket"}
      description="Das Ticket wird dem gewählten Kunden zugeordnet."
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Abbrechen
          </Button>
          <Button variant="primary" disabled={pending} onClick={() => formRef.current?.requestSubmit()}>
            {pending && <Loader2 className="animate-spin" />} Ticket erstellen
          </Button>
        </>
      }
    >
      <form ref={formRef} onSubmit={submit} className="space-y-4">
        {defaults?.parent_id && <input type="hidden" name="parent_id" value={defaults.parent_id} />}
        <Field label="Kunde">
          <Combo name="customer_id" options={customers} value={customer} onChange={(v) => setCustomer(v)} placeholder="Kunde wählen" required disabled={!!defaults?.parent_id} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Ansprechpartner">
            <Combo key={`c${customer}`} name="contact_id" options={rel?.contacts ?? []} placeholder={customer ? "Optional" : "Zuerst Kunde wählen"} disabled={!customer} />
          </Field>
          <Field label="Standort">
            <Combo key={`l${customer}`} name="location_id" options={rel?.locations ?? []} placeholder={customer ? "Optional" : "Zuerst Kunde wählen"} disabled={!customer} />
          </Field>
        </div>
        <Field label="Betreff">
          <Input name="subject" required minLength={3} maxLength={300} defaultValue={defaults?.subject} placeholder="Kurze Beschreibung des Anliegens" />
        </Field>
        <Field label="Beschreibung">
          <Textarea name="description" rows={6} placeholder="Was ist passiert? Seit wann? Wer ist betroffen?" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Kategorie">
            <Combo name="category_id" options={base?.ticketCategories ?? []} placeholder="Keine" />
          </Field>
          <Field label="Priorität">
            <Select name="priority" defaultValue="normal">
              {PRIORITY_ORDER.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY[p].label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Eingang über">
            <Select name="source" defaultValue="intern">
              <option value="intern">Intern</option>
              <option value="telefon">Telefon</option>
              <option value="email">E-Mail</option>
              <option value="monitoring">Monitoring</option>
            </Select>
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Zuständig">
            <Combo name="assignee_id" options={base?.staff ?? []} placeholder="Nicht zugewiesen" />
          </Field>
          <Field label="Projekt">
            <Combo key={`p${customer}`} name="project_id" options={rel?.projects ?? []} defaultValue={defaults?.project_id} placeholder={customer ? "Kein Projekt" : "Zuerst Kunde wählen"} disabled={!customer} />
          </Field>
        </div>
        {rel && rel.assets.length > 0 && (
          <Field label="Betroffene Geräte">
            <Combo
              key={`a${customer}`}
              options={rel.assets.filter((a) => !assets.includes(a.value))}
              value={null}
              onChange={(v) => v && setAssets((xs) => [...xs, v])}
              placeholder="Gerät hinzufügen"
            />
            {assets.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {assets.map((a) => (
                  <span key={a} className="inline-flex items-center gap-1 rounded-md bg-surface-3 px-2 py-0.5 text-xs">
                    {rel.assets.find((x) => x.value === a)?.label}
                    <button type="button" aria-label="Entfernen" onClick={() => setAssets((xs) => xs.filter((x) => x !== a))}>
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </Field>
        )}
        <Field label="Anhänge" hint="Bilder, PDF, Office-Dateien, Logs. Max. 25 MB pro Datei. Anhänge bleiben intern, bis sie freigegeben werden.">
          <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-border-strong px-3 py-2.5 text-sm text-muted hover:bg-surface-2">
            <Paperclip className="size-4" /> Dateien auswählen
            <input type="file" multiple className="sr-only" onChange={(e) => setFiles((xs) => [...xs, ...Array.from(e.target.files ?? [])])} />
          </label>
          {files.length > 0 && (
            <ul className="mt-2 space-y-1 text-xs text-muted">
              {files.map((f, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span className="truncate">{f.name}</span>
                  <button type="button" className="ml-auto text-subtle hover:text-fg" onClick={() => setFiles((xs) => xs.filter((_, j) => j !== i))} aria-label="Entfernen">
                    <X className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Field>
        {error && <p className="rounded-md bg-[var(--tone-red-bg)] px-3 py-2 text-sm text-[var(--tone-red-fg)]">{error}</p>}
      </form>
    </Sheet>
  );
}
