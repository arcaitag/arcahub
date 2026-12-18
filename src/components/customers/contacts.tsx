"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Pencil, Star, Mail, Phone, Archive, MapPin } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/misc";
import { ConfirmDialog } from "@/components/ui/confirm";
import { archiveContact, deleteLocation, saveContact, saveLocation } from "@/lib/actions/customers";

export type Contact = { id: string; first_name: string; last_name: string; full_name: string; email: string | null; phone: string | null; mobile: string | null; job_title: string | null; location_id: string | null; is_primary: boolean; is_escalation: boolean; is_vip: boolean; notes: string | null; has_portal: boolean };
export type Location = { id: string; name: string; street: string | null; postal_code: string | null; city: string | null; phone: string | null; notes: string | null; is_primary: boolean };

export function ContactsView({ customerId, contacts, locations, canEdit }: { customerId: string; contacts: Contact[]; locations: Location[]; canEdit: boolean }) {
  const router = useRouter();
  const [edit, setEdit] = React.useState<Partial<Contact> | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const loc = new Map(locations.map((l) => [l.id, l.name]));
  return (
    <div className="rounded-lg border border-border bg-surface">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <p className="text-sm font-semibold">{contacts.length} Ansprechpartner</p>
        {canEdit && (
          <Button size="sm" variant="primary" onClick={() => { setErr(null); setEdit({}); }}>
            <Plus /> Ansprechpartner
          </Button>
        )}
      </div>
      {contacts.length === 0 ? (
        <EmptyState title="Noch keine Ansprechpartner" />
      ) : (
        <ul className="divide-y divide-border">
          {contacts.map((c) => (
            <li key={c.id} className="group flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                  {c.full_name}
                  {c.is_vip && <Star className="size-3.5 fill-[var(--tone-amber-dot)] text-[var(--tone-amber-dot)]" aria-label="VIP" />}
                  {c.is_primary && <Badge tone="blue">Hauptkontakt</Badge>}
                  {c.is_escalation && <Badge tone="red">Eskalation</Badge>}
                  {c.has_portal && <Badge tone="green">Portalzugang</Badge>}
                </p>
                <p className="text-xs text-subtle">{[c.job_title, c.location_id ? loc.get(c.location_id) : null].filter(Boolean).join(" · ") || "–"}</p>
                {c.notes && <p className="mt-1 line-clamp-2 text-xs text-muted">{c.notes}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted sm:w-[420px]">
                {c.email && (
                  <a href={`mailto:${c.email}`} className="flex items-center gap-1.5 hover:text-fg">
                    <Mail className="size-3.5" /> {c.email}
                  </a>
                )}
                {(c.phone || c.mobile) && (
                  <a href={`tel:${c.phone ?? c.mobile}`} className="flex items-center gap-1.5 hover:text-fg">
                    <Phone className="size-3.5" /> {c.phone ?? c.mobile}
                  </a>
                )}
              </div>
              {canEdit && (
                <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                  <Button size="icon-sm" variant="ghost" aria-label="Bearbeiten" onClick={() => { setErr(null); setEdit(c); }}>
                    <Pencil />
                  </Button>
                  <ConfirmDialog
                    title={`${c.full_name} archivieren?`}
                    description="Der Kontakt bleibt in bestehenden Tickets sichtbar, kann aber nicht mehr ausgewählt werden."
                    confirmLabel="Archivieren"
                    destructive
                    onConfirm={async () => {
                      const r = await archiveContact(c.id);
                      if (!r.ok) toast.error(r.error);
                      else router.refresh();
                    }}
                    trigger={
                      <Button size="icon-sm" variant="ghost" aria-label="Archivieren">
                        <Archive />
                      </Button>
                    }
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Sheet
        open={!!edit}
        onOpenChange={(o) => !o && setEdit(null)}
        title={edit?.id ? "Ansprechpartner bearbeiten" : "Neuer Ansprechpartner"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEdit(null)}>Abbrechen</Button>
            <Button variant="primary" type="submit" form="contact-form" disabled={pending}>Speichern</Button>
          </>
        }
      >
        {edit && (
          <form
            id="contact-form"
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              start(async () => {
                const r = await saveContact(customerId, fd);
                if (!r.ok) {
                  setErr(r.error);
                  return;
                }
                toast.success("Gespeichert");
                setEdit(null);
                router.refresh();
              });
            }}
          >
            {edit.id && <input type="hidden" name="id" value={edit.id} />}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Vorname"><Input name="first_name" required defaultValue={edit.first_name} /></Field>
              <Field label="Nachname"><Input name="last_name" required defaultValue={edit.last_name} /></Field>
              <Field label="Funktion"><Input name="job_title" defaultValue={edit.job_title ?? ""} /></Field>
              <Field label="Standort">
                <Select name="location_id" defaultValue={edit.location_id ?? ""}>
                  <option value="">–</option>
                  {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </Select>
              </Field>
              <Field label="E-Mail" hint="Wird für die Zuordnung eingehender E-Mails verwendet" className="sm:col-span-2"><Input name="email" type="email" defaultValue={edit.email ?? ""} /></Field>
              <Field label="Telefon"><Input name="phone" defaultValue={edit.phone ?? ""} /></Field>
              <Field label="Mobile"><Input name="mobile" defaultValue={edit.mobile ?? ""} /></Field>
            </div>
            <div className="flex flex-wrap gap-5">
              <Checkbox name="is_primary" label="Hauptkontakt" defaultChecked={edit.is_primary} />
              <Checkbox name="is_escalation" label="Eskalationskontakt" defaultChecked={edit.is_escalation} />
              <Checkbox name="is_vip" label="VIP" defaultChecked={edit.is_vip} />
            </div>
            <Field label="Notizen" hint="Keine Passwörter. Nur Verweise auf den Passwortmanager."><Textarea name="notes" rows={3} defaultValue={edit.notes ?? ""} /></Field>
            {err && <p className="rounded-md bg-[var(--tone-red-bg)] px-3 py-2 text-sm text-[var(--tone-red-fg)]">{err}</p>}
          </form>
        )}
      </Sheet>
    </div>
  );
}

export function LocationsView({ customerId, locations, canEdit }: { customerId: string; locations: Location[]; canEdit: boolean }) {
  const router = useRouter();
  const [edit, setEdit] = React.useState<Partial<Location> | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  return (
    <div>
      <div className="mb-3 flex justify-end">
        {canEdit && (
          <Button size="sm" variant="primary" onClick={() => { setErr(null); setEdit({}); }}>
            <Plus /> Standort
          </Button>
        )}
      </div>
      {locations.length === 0 ? (
        <div className="rounded-lg border border-border bg-surface"><EmptyState title="Keine Standorte erfasst" /></div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {locations.map((l) => (
            <div key={l.id} className="group rounded-lg border border-border bg-surface p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <MapPin className="size-4 text-subtle" /> {l.name}
                  {l.is_primary && <Badge tone="blue">Hauptsitz</Badge>}
                </p>
                {canEdit && (
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100">
                    <Button size="icon-sm" variant="ghost" aria-label="Bearbeiten" onClick={() => { setErr(null); setEdit(l); }}><Pencil /></Button>
                    <ConfirmDialog
                      title={`Standort «${l.name}» löschen?`}
                      description="Tickets und Geräte verlieren nur die Standortangabe."
                      destructive
                      confirmLabel="Löschen"
                      onConfirm={async () => {
                        const r = await deleteLocation(l.id);
                        if (!r.ok) toast.error(r.error);
                        else router.refresh();
                      }}
                      trigger={<Button size="icon-sm" variant="ghost" aria-label="Löschen"><Archive /></Button>}
                    />
                  </div>
                )}
              </div>
              <p className="mt-2 text-sm text-muted">{l.street}</p>
              <p className="text-sm text-muted">{[l.postal_code, l.city].filter(Boolean).join(" ")}</p>
              {l.phone && <p className="mt-1 text-sm text-muted">{l.phone}</p>}
              {l.notes && <p className="mt-2 whitespace-pre-wrap text-xs text-subtle">{l.notes}</p>}
            </div>
          ))}
        </div>
      )}
      <Sheet
        open={!!edit}
        onOpenChange={(o) => !o && setEdit(null)}
        title={edit?.id ? "Standort bearbeiten" : "Neuer Standort"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEdit(null)}>Abbrechen</Button>
            <Button variant="primary" type="submit" form="location-form" disabled={pending}>Speichern</Button>
          </>
        }
      >
        {edit && (
          <form
            id="location-form"
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              start(async () => {
                const r = await saveLocation(customerId, fd);
                if (!r.ok) {
                  setErr(r.error);
                  return;
                }
                toast.success("Gespeichert");
                setEdit(null);
                router.refresh();
              });
            }}
          >
            {edit.id && <input type="hidden" name="id" value={edit.id} />}
            <Field label="Bezeichnung"><Input name="name" required defaultValue={edit.name} placeholder="z. B. Hauptsitz, Filiale Thun" /></Field>
            <Field label="Strasse"><Input name="street" defaultValue={edit.street ?? ""} /></Field>
            <div className="grid grid-cols-3 gap-4">
              <Field label="PLZ"><Input name="postal_code" defaultValue={edit.postal_code ?? ""} /></Field>
              <Field label="Ort" className="col-span-2"><Input name="city" defaultValue={edit.city ?? ""} /></Field>
            </div>
            <Field label="Telefon"><Input name="phone" defaultValue={edit.phone ?? ""} /></Field>
            <Field label="Hinweise" hint="z. B. Zutritt, Parkplatz, Serverraum. Keine Zugangscodes."><Textarea name="notes" rows={3} defaultValue={edit.notes ?? ""} /></Field>
            <Checkbox name="is_primary" label="Hauptsitz" defaultChecked={edit.is_primary} />
            {err && <p className="rounded-md bg-[var(--tone-red-bg)] px-3 py-2 text-sm text-[var(--tone-red-fg)]">{err}</p>}
          </form>
        )}
      </Sheet>
    </div>
  );
}
