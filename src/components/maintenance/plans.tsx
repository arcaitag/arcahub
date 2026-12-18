"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Plus, Play, Trash2, X, Pause, CalendarClock } from "lucide-react";
import { DataTable, columnHelper, type DataColumn } from "@/components/ui/data-table";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { ConfirmDialog } from "@/components/ui/confirm";
import { StatusBadge } from "@/components/tickets/badges";
import { deletePlan, planRuns, runAllDue, runPlanNow, saveMaintenancePlan, setPlanActive, type PlanInput } from "@/lib/actions/maintenance";
import { lookupBase, lookupCustomerRelations, lookupCustomers, lookupDocuments } from "@/lib/actions/lookups";
import { INTERVAL, PRIORITY, PRIORITY_ORDER, intervalLabel } from "@/lib/labels";
import { fmtDate, fmtRelative, todayCH } from "@/lib/format";
import type { PlanRow } from "@/lib/data/maintenance";

const h = columnHelper<PlanRow>();

export function PlansView({ plans, canManage, customerId }: { plans: PlanRow[]; canManage: boolean; customerId?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const today = todayCH();
  const openId = sp.get("id");
  const [creating, setCreating] = React.useState(false);
  const [filter, setFilter] = React.useState<"aktiv" | "faellig" | "alle">("aktiv");
  const editing = openId ? plans.find((p) => p.id === openId) ?? null : null;
  const setOpen = (id: string | null) => {
    const n = new URLSearchParams(sp.toString());
    if (id) n.set("id", id);
    else n.delete("id");
    router.replace(`${pathname}${n.size ? `?${n}` : ""}`, { scroll: false });
  };
  const soon = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
  const rows = plans.filter((p) => (filter === "alle" ? true : filter === "aktiv" ? p.is_active : p.is_active && p.next_due <= soon));

  const columns = React.useMemo<DataColumn<PlanRow>[]>(() => {
    const c: DataColumn<PlanRow>[] = [
      h.accessor("title", {
        header: "Wartung",
        cell: (x) => (
          <div>
            <span className="font-medium">{x.getValue()}</span>
            {!x.row.original.is_active && <Badge tone="gray" className="ml-2">Pausiert</Badge>}
            <div className="text-xs text-subtle">{x.row.original.checklist.length} Prüfpunkte · {x.row.original.asset_ids.length === 1 ? "1 Gerät" : `${x.row.original.asset_ids.length} Geräte`}</div>
          </div>
        ),
      }),
    ];
    if (!customerId) c.push(h.accessor("customer_name", { header: "Kunde", cell: (x) => <span className="text-muted">{x.getValue()}</span>, meta: { className: "hidden md:table-cell" } }));
    c.push(
      h.accessor("interval_unit", { header: "Intervall", cell: (x) => <span className="text-muted">{intervalLabel(x.getValue(), x.row.original.interval_count)}</span>, meta: { className: "hidden lg:table-cell" } }),
      h.accessor("next_due", {
        header: "Nächste Fälligkeit",
        cell: (x) => {
          const v = x.getValue();
          const over = x.row.original.is_active && v < today;
          return <span className={over ? "font-medium text-[var(--tone-red-fg)]" : ""}>{fmtDate(v)}{over && " · überfällig"}</span>;
        },
        meta: { className: "w-44" },
      }),
      h.accessor("assignee_name", { header: "Zuständig", cell: (x) => <span className="text-muted">{x.getValue() ?? "Nicht zugewiesen"}</span>, meta: { className: "hidden md:table-cell" } }),
      h.accessor("last_generated_at", { header: "Letztes Ticket", cell: (x) => <span className="text-xs text-subtle">{x.getValue() ? fmtRelative(x.getValue()!) : "–"}</span>, meta: { className: "hidden xl:table-cell" } }),
    );
    return c;
  }, [customerId, today]);

  return (
    <div className="rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
        {(["aktiv", "faellig", "alle"] as const).map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-md px-2.5 py-1 text-sm ${filter === f ? "bg-surface-3 font-medium" : "text-muted hover:text-fg"}`}>
            {f === "aktiv" ? "Aktiv" : f === "faellig" ? "Fällig in 14 Tagen" : "Alle"}
          </button>
        ))}
        <div className="ml-auto flex flex-wrap gap-2">
          {canManage && !customerId && (
            <ConfirmDialog
              title="Fällige Wartungen jetzt erzeugen?"
              description="Für alle aktiven Pläne werden Tickets bis zur jeweiligen Vorlaufzeit erstellt. Bereits erzeugte Termine werden nicht doppelt angelegt. Dies läuft zusätzlich täglich um 06:00 automatisch."
              confirmLabel="Erzeugen"
              onConfirm={async () => {
                const r = await runAllDue();
                if (!r.ok) return toast.error(r.error);
                toast.success(r.data!.count ? `${r.data!.count} Tickets erstellt` : "Keine fälligen Wartungen");
                router.refresh();
              }}
              trigger={<Button size="sm"><CalendarClock /> Fällige erzeugen</Button>}
            />
          )}
          {canManage && <Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus /> Wartungsplan</Button>}
        </div>
      </div>
      <DataTable
        data={rows}
        columns={columns}
        onRowClick={(r) => setOpen(r.id)}
        rowClassName={(r) => (r.is_active ? "" : "opacity-60")}
        empty={<p className="px-4 py-10 text-center text-sm text-subtle">Keine Wartungspläne</p>}
      />
      <PlanSheet
        key={editing?.id ?? (creating ? "new" : "none")}
        open={!!editing || creating}
        onOpenChange={(o) => { if (!o) { setCreating(false); setOpen(null); } }}
        plan={editing}
        customerId={customerId}
        canManage={canManage}
      />
    </div>
  );
}

function PlanSheet({ open, onOpenChange, plan, customerId, canManage }: { open: boolean; onOpenChange: (o: boolean) => void; plan: PlanRow | null; customerId?: string; canManage: boolean }) {
  const router = useRouter();
  const ro = !canManage;
  const [customers, setCustomers] = React.useState<ComboOption[]>([]);
  const [base, setBase] = React.useState<Awaited<ReturnType<typeof lookupBase>> | null>(null);
  const [assetsOpt, setAssetsOpt] = React.useState<ComboOption[]>([]);
  const [docsOpt, setDocsOpt] = React.useState<ComboOption[]>([]);
  const [runs, setRuns] = React.useState<Awaited<ReturnType<typeof planRuns>>>([]);
  const [v, setV] = React.useState(() => ({
    customer_id: plan?.customer_id ?? customerId ?? null,
    title: plan?.title ?? "",
    description: plan?.description ?? "",
    interval_unit: plan?.interval_unit ?? "monatlich",
    interval_count: plan?.interval_count ?? 1,
    next_due: plan?.next_due ?? todayCH(),
    lead_days: plan?.lead_days ?? 3,
    assignee_id: plan?.assignee_id ?? null,
    category_id: plan?.category_id ?? null,
    priority: plan?.priority ?? "normal",
    checklist: plan?.checklist ?? [],
    asset_ids: plan?.asset_ids ?? [],
    document_id: plan?.document_id ?? null,
    skip_weekends: plan?.skip_weekends ?? true,
    is_active: plan?.is_active ?? true,
  }));
  const [item, setItem] = React.useState("");
  const [err, setErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const up = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV((s) => ({ ...s, [k]: val }));

  React.useEffect(() => {
    if (!open) return;
    if (!customerId) lookupCustomers().then(setCustomers);
    lookupBase().then(setBase);
    if (plan) planRuns(plan.id).then(setRuns);
  }, [open, customerId, plan]);
  React.useEffect(() => {
    if (!open || !v.customer_id) return;
    lookupCustomerRelations(v.customer_id).then((r) => setAssetsOpt(r.assets));
    lookupDocuments(v.customer_id).then(setDocsOpt);
  }, [open, v.customer_id]);

  const save = async () => {
    setErr(null);
    setBusy(true);
    const r = await saveMaintenancePlan(plan?.id ?? null, { ...v, customer_id: v.customer_id ?? "", description: v.description || null } as PlanInput);
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    toast.success("Wartungsplan gespeichert");
    onOpenChange(false);
    router.refresh();
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={plan ? plan.title : "Neuer Wartungsplan"}
      description={plan ? `${plan.customer_name} · ${intervalLabel(plan.interval_unit, plan.interval_count)}` : "Wiederkehrende Arbeiten erzeugen automatisch Tickets."}
      footer={
        canManage ? (
          <>
            {plan && (
              <ConfirmDialog
                title="Wartungsplan löschen?"
                description="Bereits erstellte Tickets bleiben erhalten. Der Plan erzeugt keine weiteren Tickets."
                confirmLabel="Löschen"
                destructive
                onConfirm={async () => { const r = await deletePlan(plan.id); if (!r.ok) return toast.error(r.error); toast.success("Gelöscht"); onOpenChange(false); router.refresh(); }}
                trigger={<Button variant="ghost" className="mr-auto text-[var(--tone-red-fg)]"><Trash2 /> Löschen</Button>}
              />
            )}
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Abbrechen</Button>
            <Button variant="primary" onClick={save} disabled={busy || !v.customer_id}>Speichern</Button>
          </>
        ) : (
          <Button onClick={() => onOpenChange(false)}>Schliessen</Button>
        )
      }
    >
      <div className="space-y-5">
        {plan && canManage && (
          <div className="flex flex-wrap gap-2 rounded-md bg-surface-2 p-3">
            <Button
              size="sm"
              disabled={!plan.is_active}
              onClick={async () => {
                const r = await runPlanNow(plan.id);
                if (!r.ok) return toast.error(r.error);
                toast.success(r.data?.number ? `Ticket ARCA-${r.data.number} erstellt` : "Für diese Fälligkeit besteht bereits ein Ticket");
                router.refresh();
                planRuns(plan.id).then(setRuns);
              }}
            >
              <Play /> Nächste Fälligkeit jetzt als Ticket
            </Button>
            <Button size="sm" variant="ghost" onClick={async () => { const r = await setPlanActive(plan.id, !plan.is_active); if (!r.ok) toast.error(r.error); else router.refresh(); }}>
              {plan.is_active ? <><Pause /> Pausieren</> : <><Play /> Aktivieren</>}
            </Button>
          </div>
        )}
        <fieldset disabled={ro} className="grid gap-4 sm:grid-cols-2">
          {!customerId && (
            <Field label="Kunde" className="sm:col-span-2">
              <Combo options={customers} value={v.customer_id} onChange={(c) => setV((s) => ({ ...s, customer_id: c, asset_ids: [], document_id: null }))} placeholder="Kunde wählen" disabled={ro || !!plan} />
            </Field>
          )}
          <Field label="Titel" className="sm:col-span-2"><Input value={v.title} onChange={(e) => up("title", e.target.value)} maxLength={200} placeholder="z. B. Monatliche Server-Kontrolle" /></Field>
          <Field label="Beschreibung" className="sm:col-span-2"><Textarea rows={3} value={v.description ?? ""} onChange={(e) => up("description", e.target.value)} /></Field>
          <Field label="Intervall">
            <div className="flex gap-2">
              <Input type="number" min={1} max={52} value={v.interval_count} onChange={(e) => up("interval_count", Number(e.target.value))} className="w-20" aria-label="Anzahl" />
              <Select value={v.interval_unit} onChange={(e) => up("interval_unit", e.target.value)} aria-label="Einheit">
                {Object.entries(INTERVAL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </Select>
            </div>
          </Field>
          <Field label="Nächste Fälligkeit"><Input type="date" value={v.next_due} onChange={(e) => up("next_due", e.target.value)} /></Field>
          <Field label="Ticket erstellen (Tage vorher)"><Input type="number" min={0} max={60} value={v.lead_days} onChange={(e) => up("lead_days", Number(e.target.value))} /></Field>
          <Field label="Priorität">
            <Select value={v.priority} onChange={(e) => up("priority", e.target.value)}>
              {PRIORITY_ORDER.map((p) => <option key={p} value={p}>{PRIORITY[p].label}</option>)}
            </Select>
          </Field>
          <Field label="Zuständig"><Combo options={base?.staff ?? []} value={v.assignee_id} onChange={(x) => up("assignee_id", x)} placeholder="Nicht zugewiesen" disabled={ro} /></Field>
          <Field label="Ticketkategorie"><Combo options={base?.ticketCategories ?? []} value={v.category_id} onChange={(x) => up("category_id", x)} placeholder="–" disabled={ro} /></Field>
          <div className="flex flex-wrap gap-5 sm:col-span-2">
            <Checkbox label="Wochenenden überspringen (bei täglich)" checked={v.skip_weekends} onChange={(e) => up("skip_weekends", e.target.checked)} disabled={ro} />
            <Checkbox label="Aktiv" checked={v.is_active} onChange={(e) => up("is_active", e.target.checked)} disabled={ro} />
          </div>
        </fieldset>

        <section className="border-t border-border pt-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.05em] text-subtle">Checkliste im Ticket</h3>
          <ol className="space-y-1">
            {v.checklist.map((c, i) => (
              <li key={i} className="group flex items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-surface-2">
                <span className="w-5 text-xs tabular text-subtle">{i + 1}.</span>
                <span className="flex-1">{c.label}</span>
                {canManage && <button type="button" onClick={() => up("checklist", v.checklist.filter((_, j) => j !== i))} className="text-subtle opacity-0 group-hover:opacity-100" aria-label="Entfernen"><X className="size-3.5" /></button>}
              </li>
            ))}
          </ol>
          {canManage && (
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (item.trim()) { up("checklist", [...v.checklist, { label: item.trim() }]); setItem(""); } }}>
              <Input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Prüfpunkt hinzufügen" className="h-8" maxLength={300} />
              <Button size="sm" type="submit" disabled={!item.trim()}><Plus /></Button>
            </form>
          )}
        </section>

        <section className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
          <Field label="Geräte">
            <Combo key={`a${v.asset_ids.length}${v.customer_id}`} options={assetsOpt.filter((a) => !v.asset_ids.includes(a.value))} value={null} onChange={(x) => x && up("asset_ids", [...v.asset_ids, x])} placeholder="Gerät hinzufügen" disabled={ro || !v.customer_id} />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {v.asset_ids.map((a) => (
                <span key={a} className="inline-flex items-center gap-1 rounded-md bg-surface-3 px-2 py-0.5 text-xs">
                  <Link href={`/inventar/${a}`} className="hover:text-brand">{assetsOpt.find((x) => x.value === a)?.label ?? "Gerät"}</Link>
                  {canManage && <button type="button" onClick={() => up("asset_ids", v.asset_ids.filter((x) => x !== a))} aria-label="Entfernen"><X className="size-3" /></button>}
                </span>
              ))}
            </div>
          </Field>
          <Field label="Anleitung (Dokument)" hint="Wird im erzeugten Ticket verknüpft">
            <Combo options={docsOpt} value={v.document_id} onChange={(x) => up("document_id", x)} placeholder="–" disabled={ro || !v.customer_id} />
          </Field>
        </section>

        {plan && (
          <section className="border-t border-border pt-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.05em] text-subtle">Erzeugte Tickets</h3>
            {runs.length ? (
              <ul className="divide-y divide-border rounded-md border border-border text-sm">
                {runs.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 px-3 py-2">
                    <span className="w-24 text-muted">{fmtDate(r.due_date)}</span>
                    {r.tickets ? <Link href={`/tickets/${r.tickets.number}`} className="flex-1 font-mono text-xs hover:text-brand">ARCA-{r.tickets.number}</Link> : <span className="flex-1 text-subtle">Ticket gelöscht</span>}
                    {r.tickets && <StatusBadge status={r.tickets.status} />}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-subtle">Noch keine Tickets erzeugt.</p>
            )}
          </section>
        )}
        {err && <p className="rounded-md bg-[var(--tone-red-bg)] px-3 py-2 text-sm text-[var(--tone-red-fg)]">{err}</p>}
      </div>
    </Sheet>
  );
}
