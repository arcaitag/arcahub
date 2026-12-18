"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FilePlus2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/sheet";
import { Checkbox, Field, Input, Select } from "@/components/ui/input";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { createDraft } from "@/lib/actions/billing";
import { lookupCustomers } from "@/lib/actions/lookups";
import { monthEnd, monthStart, todayCH } from "@/lib/format";

export function CreateDraftButton({ customerId, from, to, label = "Rapport erstellen", size }: { customerId?: string; from?: string; to?: string; label?: string; size?: "sm" }) {
  const router = useRouter();
  const prev = (() => { const d = new Date(todayCH() + "T12:00:00Z"); d.setUTCDate(0); return d.toISOString().slice(0, 10); })();
  const [open, setOpen] = React.useState(false);
  const [customers, setCustomers] = React.useState<ComboOption[]>([]);
  const [v, setV] = React.useState({ customer_id: customerId ?? null as string | null, from: from ?? monthStart(prev), to: to ?? monthEnd(prev), group_by: "ticket", include_flat: true });
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => { if (open && !customerId) lookupCustomers().then(setCustomers); }, [open, customerId]);
  return (
    <>
      <Button size={size} variant={customerId ? "secondary" : "primary"} onClick={() => setOpen(true)}><FilePlus2 /> {label}</Button>
      <Modal open={open} onOpenChange={setOpen} title="Rapport erstellen" description="Alle offenen, verrechenbaren Leistungen im Zeitraum werden übernommen und für weitere Rapporte gesperrt."
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Abbrechen</Button><Button variant="primary" disabled={busy || !v.customer_id} onClick={async () => {
          setBusy(true);
          const r = await createDraft({ ...v, customer_id: v.customer_id! });
          setBusy(false);
          if (!r.ok) return toast.error(r.error);
          toast.success("Entwurf erstellt");
          router.push(`/verrechnung/${r.id}`);
        }}>Entwurf erstellen</Button></>}>
        <div className="space-y-4">
          {!customerId && <Field label="Kunde"><Combo options={customers} value={v.customer_id} onChange={(x) => setV({ ...v, customer_id: x })} placeholder="Kunde wählen" /></Field>}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Von"><Input type="date" value={v.from} onChange={(e) => setV({ ...v, from: e.target.value })} /></Field>
            <Field label="Bis"><Input type="date" value={v.to} onChange={(e) => setV({ ...v, to: e.target.value })} /></Field>
          </div>
          <Field label="Gruppierung">
            <Select value={v.group_by} onChange={(e) => setV({ ...v, group_by: e.target.value })}>
              <option value="ticket">Pro Ticket</option><option value="projekt">Pro Projekt</option><option value="kategorie">Pro Leistungskategorie</option><option value="keine">Chronologisch</option>
            </Select>
          </Field>
          <Checkbox label="Monatspauschale gemäss Kundenvereinbarung einrechnen" checked={v.include_flat} onChange={(e) => setV({ ...v, include_flat: e.target.checked })} />
        </div>
      </Modal>
    </>
  );
}
