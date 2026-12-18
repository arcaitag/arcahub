"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { lookupBase, lookupCustomerRelations, lookupCustomers } from "@/lib/actions/lookups";
import { deleteTimeEntry, saveTimeEntry } from "@/lib/actions/time";
import { ConfirmDialog } from "@/components/ui/confirm";
import { Trash2 } from "lucide-react";
import type { TimeEntryPrefill } from "@/components/app/shell-context";
import { todayCH } from "@/lib/format";

type Rel = Awaited<ReturnType<typeof lookupCustomerRelations>>;
type Base = Awaited<ReturnType<typeof lookupBase>>;

let baseCache: Promise<Base> | null = null;
let customersCache: Promise<ComboOption[]> | null = null;

function minutesToInput(m?: number) {
  if (!m) return "";
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
}

export function TimeEntrySheet({ open, onOpenChange, prefill, canEditOthers }: { open: boolean; onOpenChange: (o: boolean) => void; prefill: TimeEntryPrefill | null; canEditOthers?: boolean }) {
  const router = useRouter();
  const [customers, setCustomers] = React.useState<ComboOption[]>([]);
  const [base, setBase] = React.useState<Base | null>(null);
  const [rel, setRel] = React.useState<Rel | null>(null);
  const [customer, setCustomer] = React.useState<string | null>(null);
  const [ticket, setTicket] = React.useState<string | null>(null);
  const [project, setProject] = React.useState<string | null>(null);
  const [svc, setSvc] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);
  const formRef = React.useRef<HTMLFormElement>(null);
  const p = prefill ?? {};

  React.useEffect(() => {
    if (!open) return;
    setError(null);
    setCustomer(p.customer_id ?? null);
    setTicket(p.ticket_id ?? null);
    setProject(p.project_id ?? null);
    setSvc(p.service_category_id ?? null);
    baseCache ??= lookupBase();
    customersCache ??= lookupCustomers();
    baseCache.then((b) => {
      setBase(b);
      if (!p.service_category_id && b.serviceCategories[0]) setSvc((v) => v ?? b.serviceCategories[0].value);
    }).catch(() => (baseCache = null));
    customersCache.then(setCustomers).catch(() => (customersCache = null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, prefill]);

  React.useEffect(() => {
    if (!customer) {
      setRel(null);
      return;
    }
    let live = true;
    lookupCustomerRelations(customer).then((r) => live && setRel(r));
    return () => {
      live = false;
    };
  }, [customer]);

  // Ticket, das nicht in der offenen Liste ist (z. B. bereits gelöst), trotzdem anzeigen
  const ticketOptions = React.useMemo(() => {
    const opts = rel?.tickets ?? [];
    if (ticket && !opts.some((o) => o.value === ticket) && p.ticket_id === ticket) return [{ value: ticket, label: "Aktuelles Ticket" }, ...opts];
    return opts;
  }, [rel, ticket, p.ticket_id]);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const r = await saveTimeEntry(null, fd);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      toast.success(p.id ? "Zeiteintrag gespeichert" : "Zeit erfasst");
      onOpenChange(false);
      router.refresh();
    });
  };

  const locked = !!p.locked;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={p.id ? "Zeiteintrag bearbeiten" : p.fromTimer ? "Stoppuhr beenden" : "Zeit erfassen"}
      description={locked ? "Dieser Eintrag ist verrechnet und kann nicht mehr geändert werden." : "Aufwand auf Kunde, Ticket oder Projekt buchen"}
      footer={
        <>
          {p.id && !locked && (
            <ConfirmDialog
              title="Zeiteintrag löschen?"
              description="Der Eintrag wird endgültig entfernt."
              confirmLabel="Löschen"
              destructive
              onConfirm={async () => {
                const r = await deleteTimeEntry(p.id!);
                if (!r.ok) return toast.error(r.error);
                toast.success("Zeiteintrag gelöscht");
                onOpenChange(false);
                router.refresh();
              }}
              trigger={<Button variant="ghost" className="mr-auto text-[var(--tone-red-fg)]"><Trash2 /> Löschen</Button>}
            />
          )}
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Abbrechen
          </Button>
          <Button variant="primary" disabled={pending || locked} onClick={() => formRef.current?.requestSubmit()}>
            {pending && <Loader2 className="animate-spin" />} Speichern
          </Button>
        </>
      }
    >
      <form ref={formRef} onSubmit={submit} className="space-y-4" key={JSON.stringify(prefill)}>
        {p.id && <input type="hidden" name="id" value={p.id} />}
        {p.fromTimer && <input type="hidden" name="from_timer" value="1" />}
        {p.user_id && canEditOthers && <input type="hidden" name="user_id" value={p.user_id} />}
        <fieldset disabled={locked} className="space-y-4">
          <Field label="Kunde">
            <Combo
              name="customer_id"
              options={customers}
              value={customer}
              onChange={(v) => {
                setCustomer(v);
                setTicket(null);
                setProject(null);
              }}
              placeholder="Kunde wählen"
              required
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Ticket (optional)">
              <Combo name="ticket_id" options={ticketOptions} value={ticket} onChange={setTicket} placeholder={customer ? "Kein Ticket" : "Zuerst Kunde wählen"} disabled={!customer} />
            </Field>
            <Field label="Projekt (optional)">
              <Combo name="project_id" options={rel?.projects ?? []} value={project} onChange={setProject} placeholder={customer ? "Kein Projekt" : "Zuerst Kunde wählen"} disabled={!customer} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Field label="Datum" className="col-span-2 sm:col-span-1">
              <Input type="date" name="entry_date" defaultValue={p.entry_date ?? todayCH()} required />
            </Field>
            <Field label="Von">
              <Input type="time" name="start_time" defaultValue={p.start_time?.slice(0, 5) ?? ""} />
            </Field>
            <Field label="Bis">
              <Input type="time" name="end_time" defaultValue={p.end_time?.slice(0, 5) ?? ""} />
            </Field>
            <Field label="Dauer" hint="z. B. 1:30 oder 45">
              <Input name="duration" defaultValue={minutesToInput(p.duration_minutes)} placeholder="h:mm" inputMode="text" />
            </Field>
          </div>
          <Field label="Tätigkeit">
            <Textarea name="activity" rows={3} defaultValue={p.activity ?? ""} placeholder="Was wurde gemacht?" required />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Leistungskategorie">
              <Combo name="service_category_id" options={base?.serviceCategories ?? []} value={svc} onChange={setSvc} clearable={false} required />
            </Field>
            <Field label="Arbeitsort">
              <Select name="work_location" defaultValue={p.work_location ?? "remote"}>
                <option value="remote">Remote</option>
                <option value="vor_ort">Vor Ort</option>
                <option value="intern">Intern</option>
              </Select>
            </Field>
          </div>
          <Checkbox name="billable" defaultChecked={p.billable ?? true} label="Verrechenbar" />
          <details className="group rounded-md border border-border" open={!!(p.travel_minutes || p.expenses_chf || p.internal_note)}>
            <summary className="cursor-pointer select-none px-3 py-2 text-sm text-muted hover:text-fg">Reisezeit, Spesen und interne Bemerkung</summary>
            <div className="space-y-4 border-t border-border px-3 py-3">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Reisezeit" hint="z. B. 0:30">
                  <Input name="travel" defaultValue={minutesToInput(p.travel_minutes)} placeholder="h:mm" />
                </Field>
                <Field label="Spesen (CHF)">
                  <Input name="expenses_chf" inputMode="decimal" defaultValue={p.expenses_chf ? String(p.expenses_chf) : ""} placeholder="0.00" />
                </Field>
              </div>
              <Field label="Spesenbeschrieb">
                <Input name="expenses_note" defaultValue={p.expenses_note ?? ""} placeholder="z. B. Parkgebühr, Kabel" />
              </Field>
              <Field label="Interne Bemerkung" hint="Erscheint nicht auf Kundenberichten.">
                <Textarea name="internal_note" rows={2} defaultValue={p.internal_note ?? ""} />
              </Field>
            </div>
          </details>
          {error && <p className="rounded-md bg-[var(--tone-red-bg)] px-3 py-2 text-sm text-[var(--tone-red-fg)]">{error}</p>}
        </fieldset>
      </form>
    </Sheet>
  );
}
