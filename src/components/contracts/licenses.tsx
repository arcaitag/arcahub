"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2, Search } from "lucide-react";
import { DataTable, columnHelper, type DataColumn } from "@/components/ui/data-table";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { ConfirmDialog } from "@/components/ui/confirm";
import { deleteLicense, lookupContracts, saveLicense, type LicenseInput } from "@/lib/actions/contracts";
import { lookupCustomers } from "@/lib/actions/lookups";
import { fmtChf, fmtDate, todayCH } from "@/lib/format";
import type { LicenseRow } from "@/lib/data/contracts";

const TYPES: Record<string, string> = { abo: "Abonnement", kauf: "Kauflizenz", oem: "OEM", volumen: "Volumenlizenz", open_source: "Open Source" };
const BILLING: Record<string, string> = { monatlich: "pro Monat", jaehrlich: "pro Jahr", einmalig: "einmalig" };
const h = columnHelper<LicenseRow>();

export function LicensesView({ rows, canManage, canFinance, customerId }: { rows: LicenseRow[]; canManage: boolean; canFinance: boolean; customerId?: string }) {
  const [q, setQ] = React.useState("");
  const [only, setOnly] = React.useState<"" | "ueber" | "erneuerung">("");
  const [edit, setEdit] = React.useState<LicenseRow | "new" | null>(null);
  const today = todayCH();
  const in60 = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10);
  const term = q.trim().toLowerCase();
  const filtered = rows.filter((r) =>
    (!term || `${r.product} ${r.vendor ?? ""} ${r.customer_name}`.toLowerCase().includes(term)) &&
    (only === "" || (only === "ueber" ? r.assigned > r.quantity : !!r.renewal_date && r.renewal_date <= in60)),
  );
  const columns = React.useMemo<DataColumn<LicenseRow>[]>(() => {
    const c: DataColumn<LicenseRow>[] = [
      h.accessor("product", { header: "Produkt", cell: (x) => <div><span className="font-medium">{x.getValue()}</span><div className="text-xs text-subtle">{[x.row.original.vendor, TYPES[x.row.original.license_type]].filter(Boolean).join(" · ")}</div></div> }),
    ];
    if (!customerId) c.push(h.accessor("customer_name", { header: "Kunde", cell: (x) => <span className="text-muted">{x.getValue()}</span>, meta: { className: "hidden md:table-cell" } }));
    c.push(
      h.accessor("assigned", {
        header: "Zugewiesen",
        cell: (x) => {
          const r = x.row.original;
          const pct = r.quantity ? Math.min(100, Math.round((r.assigned / r.quantity) * 100)) : 0;
          return (
            <span className="flex items-center gap-2">
              <span className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-3"><span className="block h-full rounded-full" style={{ width: `${pct}%`, background: r.assigned > r.quantity ? "var(--tone-red-dot)" : pct > 90 ? "var(--tone-amber-dot)" : "var(--tone-green-dot)" }} /></span>
              <span className="tabular text-sm">{r.assigned} / {r.quantity}</span>
              {r.assigned > r.quantity && <Badge tone="red">Unterlizenziert</Badge>}
            </span>
          );
        },
        meta: { className: "w-56" },
      }),
      h.accessor("renewal_date", {
        header: "Erneuerung",
        cell: (x) => { const v = x.getValue(); return v ? <span className={v < today ? "text-[var(--tone-red-fg)]" : v <= in60 ? "text-[var(--tone-amber-fg)]" : "text-muted"}>{fmtDate(v)}</span> : <span className="text-subtle">–</span>; },
        meta: { className: "w-32" },
      }),
      h.accessor("contract_title", { header: "Vertrag", cell: (x) => <span className="text-muted">{x.getValue() ?? "–"}</span>, meta: { className: "hidden xl:table-cell" } }),
    );
    if (canFinance) c.push(h.display({ id: "preis", header: "Preis/Stk.", cell: (x) => <span className="tabular">{x.row.original.fin?.unit_price_chf != null ? `${fmtChf(x.row.original.fin.unit_price_chf)} ${BILLING[x.row.original.fin.billing_interval ?? ""] ?? ""}` : "–"}</span>, meta: { className: "hidden lg:table-cell text-right" } }));
    return c;
  }, [customerId, canFinance, today, in60]);

  return (
    <div className="rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
        <div className="relative w-full max-w-[240px]">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Produkt, Hersteller" className="pl-8" aria-label="Lizenzen filtern" />
        </div>
        <Select value={only} onChange={(e) => setOnly(e.target.value as typeof only)} className="w-[200px]" aria-label="Filter">
          <option value="">Alle Lizenzen</option>
          <option value="ueber">Unterlizenziert</option>
          <option value="erneuerung">Erneuerung in 60 Tagen</option>
        </Select>
        {canManage && <Button size="sm" variant="primary" className="ml-auto" onClick={() => setEdit("new")}><Plus /> Lizenz</Button>}
      </div>
      <DataTable data={filtered} columns={columns} onRowClick={(r) => setEdit(r)} empty={<p className="px-4 py-10 text-center text-sm text-subtle">Keine Lizenzen</p>} />
      <LicenseSheet key={edit === "new" ? "new" : edit?.id ?? "none"} l={edit === "new" ? null : edit} open={!!edit} onOpenChange={(o) => !o && setEdit(null)} customerId={customerId} canManage={canManage} canFinance={canFinance} />
    </div>
  );
}

function LicenseSheet({ l, open, onOpenChange, customerId, canManage, canFinance }: { l: LicenseRow | null; open: boolean; onOpenChange: (o: boolean) => void; customerId?: string; canManage: boolean; canFinance: boolean }) {
  const router = useRouter();
  const [customers, setCustomers] = React.useState<ComboOption[]>([]);
  const [contracts, setContracts] = React.useState<ComboOption[]>([]);
  const [v, setV] = React.useState(() => ({
    customer_id: l?.customer_id ?? customerId ?? null, contract_id: l?.contract_id ?? null, product: l?.product ?? "", vendor: l?.vendor ?? "", license_type: l?.license_type ?? "abo",
    quantity: (l?.quantity ?? 1).toString(), assigned: (l?.assigned ?? 0).toString(), start_date: l?.start_date ?? "", renewal_date: l?.renewal_date ?? "", license_reference: l?.license_reference ?? "", notes: l?.notes ?? "",
  }));
  const [fin, setFin] = React.useState({ unit_cost_chf: l?.fin?.unit_cost_chf?.toString() ?? "", unit_price_chf: l?.fin?.unit_price_chf?.toString() ?? "", billing_interval: l?.fin?.billing_interval ?? "" });
  const [err, setErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const up = (k: keyof typeof v, val: unknown) => setV((s) => ({ ...s, [k]: val }));
  React.useEffect(() => { if (open && !customerId) lookupCustomers().then(setCustomers); }, [open, customerId]);
  React.useEffect(() => { if (open && v.customer_id) lookupContracts(v.customer_id).then(setContracts); }, [open, v.customer_id]);
  const ro = !canManage;
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={l ? l.product : "Neue Lizenz"}
      description={l?.customer_name}
      footer={canManage ? (
        <>
          {l && <ConfirmDialog title="Lizenz löschen?" confirmLabel="Löschen" destructive onConfirm={async () => { const r = await deleteLicense(l.id); if (!r.ok) return toast.error(r.error); toast.success("Gelöscht"); onOpenChange(false); router.refresh(); }} trigger={<Button variant="ghost" className="mr-auto text-[var(--tone-red-fg)]"><Trash2 /> Löschen</Button>} />}
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Abbrechen</Button>
          <Button variant="primary" disabled={busy || !v.customer_id} onClick={async () => {
            setBusy(true); setErr(null);
            const r = await saveLicense(l?.id ?? null, { ...v, customer_id: v.customer_id ?? "", fin: canFinance ? fin : undefined } as LicenseInput);
            setBusy(false);
            if (!r.ok) return setErr(r.error);
            toast.success("Lizenz gespeichert"); onOpenChange(false); router.refresh();
          }}>Speichern</Button>
        </>
      ) : <Button onClick={() => onOpenChange(false)}>Schliessen</Button>}
    >
      <fieldset disabled={ro} className="space-y-4">
        {!customerId && <Field label="Kunde"><Combo options={customers} value={v.customer_id} onChange={(x) => setV((s) => ({ ...s, customer_id: x, contract_id: null }))} placeholder="Kunde wählen" disabled={ro} /></Field>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Produkt" className="sm:col-span-2"><Input value={v.product} onChange={(e) => up("product", e.target.value)} placeholder="z. B. Microsoft 365 Business Premium" /></Field>
          <Field label="Hersteller"><Input value={v.vendor} onChange={(e) => up("vendor", e.target.value)} /></Field>
          <Field label="Lizenzart"><Select value={v.license_type} onChange={(e) => up("license_type", e.target.value)}>{Object.entries(TYPES).map(([k, x]) => <option key={k} value={k}>{x}</option>)}</Select></Field>
          <Field label="Anzahl"><Input type="number" min={0} value={v.quantity} onChange={(e) => up("quantity", e.target.value)} /></Field>
          <Field label="Davon zugewiesen"><Input type="number" min={0} value={v.assigned} onChange={(e) => up("assigned", e.target.value)} /></Field>
          <Field label="Beginn"><Input type="date" value={v.start_date} onChange={(e) => up("start_date", e.target.value)} /></Field>
          <Field label="Erneuerung"><Input type="date" value={v.renewal_date} onChange={(e) => up("renewal_date", e.target.value)} /></Field>
          <Field label="Vertrag"><Combo options={contracts} value={v.contract_id} onChange={(x) => up("contract_id", x)} placeholder="–" disabled={ro || !v.customer_id} /></Field>
          <Field label="Referenz" hint="Bestell- oder Vertragsnummer, kein Lizenzschlüssel"><Input value={v.license_reference} onChange={(e) => up("license_reference", e.target.value)} /></Field>
        </div>
        {canFinance && (
          <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-3">
            <p className="text-xs font-semibold uppercase tracking-[0.05em] text-subtle sm:col-span-3">Konditionen pro Stück</p>
            <Field label="Einkauf (CHF)"><Input inputMode="decimal" value={fin.unit_cost_chf} onChange={(e) => setFin({ ...fin, unit_cost_chf: e.target.value })} /></Field>
            <Field label="Verkauf (CHF)"><Input inputMode="decimal" value={fin.unit_price_chf} onChange={(e) => setFin({ ...fin, unit_price_chf: e.target.value })} /></Field>
            <Field label="Abrechnung"><Select value={fin.billing_interval} onChange={(e) => setFin({ ...fin, billing_interval: e.target.value })}><option value="">–</option>{Object.entries(BILLING).map(([k, x]) => <option key={k} value={k}>{x}</option>)}</Select></Field>
          </div>
        )}
        <Field label="Notizen" hint="Lizenzschlüssel gehören in den Passwortmanager."><Textarea rows={3} value={v.notes} onChange={(e) => up("notes", e.target.value)} /></Field>
        {err && <p className="rounded-md bg-[var(--tone-red-bg)] px-3 py-2 text-sm text-[var(--tone-red-fg)]">{err}</p>}
      </fieldset>
    </Sheet>
  );
}
