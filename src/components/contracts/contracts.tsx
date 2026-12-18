"use client";
import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2, Search } from "lucide-react";
import { DataTable, columnHelper, type DataColumn } from "@/components/ui/data-table";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { ConfirmDialog } from "@/components/ui/confirm";
import { deleteContract, saveContract, type ContractInput } from "@/lib/actions/contracts";
import { lookupBase, lookupCustomers } from "@/lib/actions/lookups";
import { CONTRACT_STATUS, CONTRACT_TYPE } from "@/lib/labels";
import { fmtChf, fmtDate, todayCH } from "@/lib/format";
import type { ContractRow } from "@/lib/data/contracts";

const h = columnHelper<ContractRow>();
const BILLING: Record<string, string> = { monatlich: "monatlich", quartalsweise: "quartalsweise", jaehrlich: "jährlich", einmalig: "einmalig" };

function daysUntil(d: string | null) {
  return d ? Math.round((new Date(d).getTime() - new Date(todayCH()).getTime()) / 864e5) : null;
}

export function NoticeHint({ c }: { c: Pick<ContractRow, "notice_deadline" | "reminder_days" | "status" | "auto_renew"> }) {
  const d = daysUntil(c.notice_deadline);
  if (d === null || c.status !== "aktiv") return null;
  if (d < 0) return <Badge tone="gray">{c.auto_renew ? "verlängert sich" : "Frist verstrichen"}</Badge>;
  if (d <= c.reminder_days) return <Badge tone={d <= 30 ? "red" : "amber"}>in {d} Tagen</Badge>;
  return null;
}

export function ContractsView({ rows, canManage, canFinance, customerId }: { rows: ContractRow[]; canManage: boolean; canFinance: boolean; customerId?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [q, setQ] = React.useState("");
  const [type, setType] = React.useState("");
  const [status, setStatus] = React.useState("aktiv");
  const [creating, setCreating] = React.useState(false);
  const openId = sp.get("id");
  const editing = openId ? rows.find((r) => r.id === openId) ?? null : null;
  const setOpen = (id: string | null) => {
    const n = new URLSearchParams(sp.toString());
    if (id) n.set("id", id); else n.delete("id");
    router.replace(`${pathname}${n.size ? `?${n}` : ""}`, { scroll: false });
  };
  const term = q.trim().toLowerCase();
  const filtered = rows.filter((r) => (!type || r.type === type) && (!status || r.status === status) && (!term || `${r.title} ${r.provider ?? ""} ${r.customer_name} ${r.reference ?? ""}`.toLowerCase().includes(term)));

  const columns = React.useMemo<DataColumn<ContractRow>[]>(() => {
    const c: DataColumn<ContractRow>[] = [
      h.accessor("title", { header: "Vertrag", cell: (x) => <div><span className="font-medium">{x.getValue()}</span><div className="text-xs text-subtle">{CONTRACT_TYPE[x.row.original.type]}{x.row.original.provider ? ` · ${x.row.original.provider}` : ""}</div></div> }),
    ];
    if (!customerId) c.push(h.accessor("customer_name", { header: "Kunde", cell: (x) => <span className="text-muted">{x.getValue()}</span>, meta: { className: "hidden md:table-cell" } }));
    c.push(
      h.accessor("end_date", {
        header: "Laufzeit",
        cell: (x) => <span className="text-muted">{x.row.original.start_date ? fmtDate(x.row.original.start_date) : "offen"} – {x.getValue() ? fmtDate(x.getValue()!) : "unbefristet"}{x.row.original.auto_renew ? " ↻" : ""}</span>,
        meta: { className: "hidden lg:table-cell" },
      }),
      h.accessor("notice_deadline", {
        header: "Kündigungsfrist",
        cell: (x) => <span className="flex items-center gap-2">{x.getValue() ? fmtDate(x.getValue()!) : <span className="text-subtle">–</span>}<NoticeHint c={x.row.original} /></span>,
        meta: { className: "w-48" },
      }),
    );
    if (canFinance) c.push(h.display({ id: "betrag", header: "Preis", cell: (x) => <span className="tabular">{x.row.original.fin?.price_chf != null ? `${fmtChf(x.row.original.fin.price_chf)} ${BILLING[x.row.original.fin.billing_interval ?? ""] ?? ""}` : "–"}</span>, meta: { className: "hidden xl:table-cell text-right" } }));
    c.push(h.accessor("status", { header: "Status", cell: (x) => <Badge tone={CONTRACT_STATUS[x.getValue()]?.tone} dot>{CONTRACT_STATUS[x.getValue()]?.label}</Badge>, meta: { className: "w-32" } }));
    return c;
  }, [customerId, canFinance]);

  return (
    <div className="rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
        <div className="relative w-full max-w-[240px]">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Titel, Anbieter, Referenz" className="pl-8" aria-label="Verträge filtern" />
        </div>
        <Select value={type} onChange={(e) => setType(e.target.value)} className="w-[calc(50%-0.25rem)] sm:w-[160px]" aria-label="Typ">
          <option value="">Alle Typen</option>
          {Object.entries(CONTRACT_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-[calc(50%-0.25rem)] sm:w-[140px]" aria-label="Status">
          <option value="">Alle Status</option>
          {Object.entries(CONTRACT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </Select>
        {canManage && <Button size="sm" variant="primary" className="ml-auto" onClick={() => setCreating(true)}><Plus /> Vertrag</Button>}
      </div>
      <DataTable data={filtered} columns={columns} onRowClick={(r) => setOpen(r.id)} empty={<p className="px-4 py-10 text-center text-sm text-subtle">Keine Verträge</p>} />
      <ContractSheet
        key={editing?.id ?? (creating ? "new" : "none")}
        open={!!editing || creating}
        onOpenChange={(o) => { if (!o) { setCreating(false); setOpen(null); } }}
        c={editing}
        customerId={customerId}
        canManage={canManage}
        canFinance={canFinance}
      />
    </div>
  );
}

function ContractSheet({ open, onOpenChange, c, customerId, canManage, canFinance }: { open: boolean; onOpenChange: (o: boolean) => void; c: ContractRow | null; customerId?: string; canManage: boolean; canFinance: boolean }) {
  const router = useRouter();
  const [customers, setCustomers] = React.useState<ComboOption[]>([]);
  const [staff, setStaff] = React.useState<ComboOption[]>([]);
  const [v, setV] = React.useState(() => ({
    customer_id: c?.customer_id ?? customerId ?? null, type: c?.type ?? "support", title: c?.title ?? "", provider: c?.provider ?? "", reference: c?.reference ?? "",
    start_date: c?.start_date ?? "", end_date: c?.end_date ?? "", notice_period_days: c?.notice_period_days?.toString() ?? "", auto_renew: c?.auto_renew ?? false,
    renewal_months: c?.renewal_months?.toString() ?? "", included_hours_per_month: c?.included_hours_per_month?.toString() ?? "", responsible_id: c?.responsible_id ?? null,
    status: c?.status ?? "aktiv", reminder_days: (c?.reminder_days ?? 60).toString(), notes: c?.notes ?? "",
  }));
  const [fin, setFin] = React.useState({ cost_chf: c?.fin?.cost_chf?.toString() ?? "", price_chf: c?.fin?.price_chf?.toString() ?? "", billing_interval: c?.fin?.billing_interval ?? "" });
  const [err, setErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const up = (k: keyof typeof v, val: unknown) => setV((s) => ({ ...s, [k]: val }));
  React.useEffect(() => {
    if (!open) return;
    if (!customerId) lookupCustomers().then(setCustomers);
    lookupBase().then((b) => setStaff(b.staff));
  }, [open, customerId]);
  const ro = !canManage;

  const save = async () => {
    setBusy(true); setErr(null);
    const r = await saveContract(c?.id ?? null, { ...v, customer_id: v.customer_id ?? "", fin: canFinance ? fin : undefined } as ContractInput);
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    toast.success("Vertrag gespeichert");
    onOpenChange(false);
    router.refresh();
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={c ? c.title : "Neuer Vertrag"}
      description={c ? c.customer_name : undefined}
      footer={canManage ? (
        <>
          {c && (
            <ConfirmDialog title="Vertrag löschen?" description="Zugeordnete Lizenzen bleiben bestehen, verlieren aber den Vertragsbezug." confirmLabel="Löschen" destructive
              onConfirm={async () => { const r = await deleteContract(c.id); if (!r.ok) return toast.error(r.error); toast.success("Gelöscht"); onOpenChange(false); router.refresh(); }}
              trigger={<Button variant="ghost" className="mr-auto text-[var(--tone-red-fg)]"><Trash2 /> Löschen</Button>} />
          )}
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Abbrechen</Button>
          <Button variant="primary" onClick={save} disabled={busy || !v.customer_id}>Speichern</Button>
        </>
      ) : <Button onClick={() => onOpenChange(false)}>Schliessen</Button>}
    >
      <fieldset disabled={ro} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          {!customerId && <Field label="Kunde" className="sm:col-span-2"><Combo options={customers} value={v.customer_id} onChange={(x) => up("customer_id", x)} placeholder="Kunde wählen" disabled={ro} /></Field>}
          <Field label="Titel" className="sm:col-span-2"><Input value={v.title} onChange={(e) => up("title", e.target.value)} maxLength={200} /></Field>
          <Field label="Typ"><Select value={v.type} onChange={(e) => up("type", e.target.value)}>{Object.entries(CONTRACT_TYPE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
          <Field label="Status"><Select value={v.status} onChange={(e) => up("status", e.target.value)}>{Object.entries(CONTRACT_STATUS).map(([k, l]) => <option key={k} value={k}>{l.label}</option>)}</Select></Field>
          <Field label="Anbieter"><Input value={v.provider} onChange={(e) => up("provider", e.target.value)} /></Field>
          <Field label="Vertragsnummer / Referenz"><Input value={v.reference} onChange={(e) => up("reference", e.target.value)} /></Field>
          <Field label="Beginn"><Input type="date" value={v.start_date} onChange={(e) => up("start_date", e.target.value)} /></Field>
          <Field label="Ende"><Input type="date" value={v.end_date} onChange={(e) => up("end_date", e.target.value)} /></Field>
          <Field label="Kündigungsfrist (Tage vor Ende)"><Input type="number" min={0} value={v.notice_period_days} onChange={(e) => up("notice_period_days", e.target.value)} /></Field>
          <Field label="Erinnerung (Tage vor Frist)"><Input type="number" min={0} max={365} value={v.reminder_days} onChange={(e) => up("reminder_days", e.target.value)} /></Field>
          <div className="flex items-end gap-3 pb-1.5"><Checkbox label="Verlängert sich automatisch" checked={v.auto_renew} onChange={(e) => up("auto_renew", e.target.checked)} /></div>
          {v.auto_renew && <Field label="Verlängerung um (Monate)"><Input type="number" min={1} value={v.renewal_months} onChange={(e) => up("renewal_months", e.target.value)} /></Field>}
          <Field label="Inklusivstunden pro Monat" hint="Kontingent für die Abrechnung"><Input inputMode="decimal" value={v.included_hours_per_month} onChange={(e) => up("included_hours_per_month", e.target.value)} /></Field>
          <Field label="Verantwortlich"><Combo options={staff} value={v.responsible_id} onChange={(x) => up("responsible_id", x)} placeholder="–" disabled={ro} /></Field>
        </div>
        {canFinance && (
          <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-3">
            <p className="text-xs font-semibold uppercase tracking-[0.05em] text-subtle sm:col-span-3">Konditionen</p>
            <Field label="Einkauf (CHF)"><Input inputMode="decimal" value={fin.cost_chf} onChange={(e) => setFin({ ...fin, cost_chf: e.target.value })} /></Field>
            <Field label="Verkauf (CHF)"><Input inputMode="decimal" value={fin.price_chf} onChange={(e) => setFin({ ...fin, price_chf: e.target.value })} /></Field>
            <Field label="Abrechnung">
              <Select value={fin.billing_interval} onChange={(e) => setFin({ ...fin, billing_interval: e.target.value })}>
                <option value="">–</option>
                {Object.entries(BILLING).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </Select>
            </Field>
          </div>
        )}
        <Field label="Notizen" hint="Keine Zugangsdaten oder Lizenzschlüssel."><Textarea rows={3} value={v.notes} onChange={(e) => up("notes", e.target.value)} /></Field>
        {err && <p className="rounded-md bg-[var(--tone-red-bg)] px-3 py-2 text-sm text-[var(--tone-red-fg)]">{err}</p>}
      </fieldset>
    </Sheet>
  );
}
