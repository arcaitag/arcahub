"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { saveAsset } from "@/lib/actions/assets";
import { lookupCustomerRelations, lookupCustomers } from "@/lib/actions/lookups";
import { ASSET_CATEGORY, ASSET_STATUS, LIFECYCLE } from "@/lib/labels";

export type AssetInitial = Partial<{
  id: string; name: string; category: string; customer_id: string; location_id: string | null; contact_id: string | null; parent_asset_id: string | null;
  user_name: string | null; manufacturer: string | null; model: string | null; serial_number: string | null; operating_system: string | null; cpu: string | null;
  ram_gb: number | null; storage_gb: number | null; ip_address: string | null; mac_address: string | null; vlan: string | null; purchase_date: string | null;
  warranty_until: string | null; supplier: string | null; status: string; lifecycle: string; notes: string | null;
}>;

const NETWORK = new Set(["computer", "notebook", "server", "vm", "firewall", "switch", "access_point", "drucker", "nas", "usv", "telefonanlage", "smartphone", "tablet"]);
const HARDWARE = new Set(["computer", "notebook", "server", "vm", "nas", "smartphone", "tablet"]);

export function AssetSheet({ open, onOpenChange, initial, lockCustomer }: { open: boolean; onOpenChange: (o: boolean) => void; initial: AssetInitial; lockCustomer?: boolean }) {
  const router = useRouter();
  const [customers, setCustomers] = React.useState<ComboOption[]>([]);
  const [customer, setCustomer] = React.useState<string | null>(initial.customer_id ?? null);
  const [rel, setRel] = React.useState<{ contacts: ComboOption[]; locations: ComboOption[]; assets: ComboOption[] }>({ contacts: [], locations: [], assets: [] });
  const [category, setCategory] = React.useState(initial.category ?? "computer");
  const [err, setErr] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();

  React.useEffect(() => {
    if (!open) return;
    setCustomer(initial.customer_id ?? null);
    setCategory(initial.category ?? "computer");
    setErr(null);
    if (!lockCustomer) lookupCustomers().then(setCustomers);
  }, [open, initial, lockCustomer]);
  React.useEffect(() => {
    if (!open || !customer) return;
    lookupCustomerRelations(customer).then((r) => setRel({ contacts: r.contacts, locations: r.locations, assets: r.assets.filter((a) => a.value !== initial.id) }));
  }, [open, customer, initial.id]);

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={initial.id ? "Gerät bearbeiten" : "Neues Gerät"}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Abbrechen</Button>
          <Button variant="primary" type="submit" form="asset-form" disabled={pending || !customer}>Speichern</Button>
        </>
      }
    >
      <form
        id="asset-form"
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          start(async () => {
            const r = await saveAsset(initial.id ?? null, fd);
            if (!r.ok) return setErr(r.error);
            toast.success(initial.id ? "Gerät gespeichert" : "Gerät erfasst");
            onOpenChange(false);
            if (!initial.id && r.id) router.push(`/inventar/${r.id}`);
            else router.refresh();
          });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Bezeichnung" className="sm:col-span-2"><Input name="name" required maxLength={200} defaultValue={initial.name} placeholder="z. B. ALP-PC-014" /></Field>
          <Field label="Kategorie">
            <Select name="category" value={category} onChange={(e) => setCategory(e.target.value)}>
              {Object.entries(ASSET_CATEGORY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
          {lockCustomer ? (
            <input type="hidden" name="customer_id" value={customer ?? ""} />
          ) : (
            <Field label="Kunde"><Combo options={customers} value={customer} onChange={setCustomer} name="customer_id" placeholder="Kunde wählen" required /></Field>
          )}
          <Field label="Status">
            <Select name="status" defaultValue={initial.status ?? "in_betrieb"}>
              {Object.entries(ASSET_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </Select>
          </Field>
          <Field label="Lebenszyklus">
            <Select name="lifecycle" defaultValue={initial.lifecycle ?? "aktiv"}>
              {Object.entries(LIFECYCLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
          <Field label="Standort"><Combo key={`l${customer}`} options={rel.locations} defaultValue={initial.location_id ?? null} name="location_id" placeholder="–" clearable disabled={!customer} /></Field>
          <Field label="Ansprechpartner"><Combo key={`c${customer}`} options={rel.contacts} defaultValue={initial.contact_id ?? null} name="contact_id" placeholder="–" clearable disabled={!customer} /></Field>
          <Field label="Benutzer"><Input name="user_name" defaultValue={initial.user_name ?? ""} /></Field>
          <Field label="Übergeordnetes Gerät" hint="z. B. Host einer VM"><Combo key={`p${customer}`} options={rel.assets} defaultValue={initial.parent_asset_id ?? null} name="parent_asset_id" placeholder="–" clearable disabled={!customer} /></Field>
        </div>

        <fieldset className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
          <legend className="mb-1 text-xs font-semibold uppercase tracking-[0.05em] text-subtle">Hardware</legend>
          <Field label="Hersteller"><Input name="manufacturer" defaultValue={initial.manufacturer ?? ""} /></Field>
          <Field label="Modell"><Input name="model" defaultValue={initial.model ?? ""} /></Field>
          <Field label="Seriennummer"><Input name="serial_number" defaultValue={initial.serial_number ?? ""} /></Field>
          <Field label="Betriebssystem / Firmware"><Input name="operating_system" defaultValue={initial.operating_system ?? ""} /></Field>
          {HARDWARE.has(category) && (
            <>
              <Field label="Prozessor"><Input name="cpu" defaultValue={initial.cpu ?? ""} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="RAM (GB)"><Input name="ram_gb" inputMode="decimal" defaultValue={initial.ram_gb ?? ""} /></Field>
                <Field label="Speicher (GB)"><Input name="storage_gb" inputMode="decimal" defaultValue={initial.storage_gb ?? ""} /></Field>
              </div>
            </>
          )}
        </fieldset>

        {NETWORK.has(category) && (
          <fieldset className="grid gap-4 border-t border-border pt-4 sm:grid-cols-3">
            <legend className="mb-1 text-xs font-semibold uppercase tracking-[0.05em] text-subtle">Netzwerk</legend>
            <Field label="IP-Adresse"><Input name="ip_address" defaultValue={initial.ip_address ?? ""} placeholder="10.10.10.5" /></Field>
            <Field label="MAC-Adresse"><Input name="mac_address" defaultValue={initial.mac_address ?? ""} placeholder="00:11:22:33:44:55" /></Field>
            <Field label="VLAN"><Input name="vlan" defaultValue={initial.vlan ?? ""} /></Field>
          </fieldset>
        )}

        <fieldset className="grid gap-4 border-t border-border pt-4 sm:grid-cols-3">
          <legend className="mb-1 text-xs font-semibold uppercase tracking-[0.05em] text-subtle">Beschaffung</legend>
          <Field label="Kaufdatum"><Input type="date" name="purchase_date" defaultValue={initial.purchase_date ?? ""} /></Field>
          <Field label="Garantie bis"><Input type="date" name="warranty_until" defaultValue={initial.warranty_until ?? ""} /></Field>
          <Field label="Lieferant"><Input name="supplier" defaultValue={initial.supplier ?? ""} /></Field>
        </fieldset>

        <Field label="Notizen" hint="Keine Passwörter oder Zugangsdaten. Nur Verweise auf den Passwortmanager."><Textarea name="notes" rows={3} defaultValue={initial.notes ?? ""} /></Field>
        {err && <p className="rounded-md bg-[var(--tone-red-bg)] px-3 py-2 text-sm text-[var(--tone-red-fg)]">{err}</p>}
      </form>
    </Sheet>
  );
}

export function NewAssetButton({ customerId }: { customerId?: string }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>Gerät erfassen</Button>
      <AssetSheet open={open} onOpenChange={setOpen} initial={customerId ? { customer_id: customerId } : {}} lockCustomer={!!customerId} />
    </>
  );
}
