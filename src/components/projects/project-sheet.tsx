"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { X, Plus } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { saveProject, type ProjectInput } from "@/lib/actions/projects";
import { lookupBase, lookupCustomers } from "@/lib/actions/lookups";
import { PROJECT_STATUS } from "@/lib/labels";
import type { ProjectRow } from "@/lib/data/projects";

export function ProjectSheet({ open, onOpenChange, project, members, customerId, canManage, canFinance }: {
  open: boolean; onOpenChange: (o: boolean) => void; project: ProjectRow | null; members?: string[]; customerId?: string; canManage: boolean; canFinance: boolean;
}) {
  const router = useRouter();
  const [customers, setCustomers] = React.useState<ComboOption[]>([]);
  const [staff, setStaff] = React.useState<ComboOption[]>([]);
  const [v, setV] = React.useState(() => ({
    customer_id: project?.customer_id ?? customerId ?? null, name: project?.name ?? "", description: project?.description ?? "", lead_id: project?.lead_id ?? null,
    status: project?.status ?? "geplant", start_date: project?.start_date ?? "", end_date: project?.end_date ?? "", budget_hours: project?.budget_hours?.toString() ?? "",
  }));
  const [mem, setMem] = React.useState<string[]>(members ?? []);
  const [fin, setFin] = React.useState({ budget_chf: project?.fin?.budget_chf?.toString() ?? "", fixed_price: project?.fin?.fixed_price ?? false });
  const [err, setErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const up = (k: keyof typeof v, val: unknown) => setV((s) => ({ ...s, [k]: val }));
  React.useEffect(() => {
    if (!open) return;
    if (!customerId && !project) lookupCustomers().then(setCustomers);
    lookupBase().then((b) => setStaff(b.staff));
  }, [open, customerId, project]);

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={project ? "Projekt bearbeiten" : "Neues Projekt"}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Abbrechen</Button>
          <Button variant="primary" disabled={busy || !v.customer_id} onClick={async () => {
            setBusy(true); setErr(null);
            const r = await saveProject(project?.id ?? null, { ...v, customer_id: v.customer_id ?? "", members: mem, fin: canFinance && canManage ? fin : undefined } as ProjectInput);
            setBusy(false);
            if (!r.ok) return setErr(r.error);
            toast.success("Projekt gespeichert");
            onOpenChange(false);
            if (!project && r.id) router.push(`/projekte/${r.id}`); else router.refresh();
          }}>Speichern</Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          {!customerId && !project && <Field label="Kunde" className="sm:col-span-2"><Combo options={customers} value={v.customer_id} onChange={(x) => up("customer_id", x)} placeholder="Kunde wählen" /></Field>}
          <Field label="Projektname" className="sm:col-span-2"><Input value={v.name} onChange={(e) => up("name", e.target.value)} maxLength={200} /></Field>
          <Field label="Beschreibung" className="sm:col-span-2"><Textarea rows={3} value={v.description} onChange={(e) => up("description", e.target.value)} /></Field>
          <Field label="Projektleitung"><Combo options={staff} value={v.lead_id} onChange={(x) => up("lead_id", x)} placeholder="–" /></Field>
          <Field label="Status"><Select value={v.status} onChange={(e) => up("status", e.target.value)}>{Object.entries(PROJECT_STATUS).map(([k, x]) => <option key={k} value={k}>{x.label}</option>)}</Select></Field>
          <Field label="Start"><Input type="date" value={v.start_date} onChange={(e) => up("start_date", e.target.value)} /></Field>
          <Field label="Ende"><Input type="date" value={v.end_date} onChange={(e) => up("end_date", e.target.value)} /></Field>
          <Field label="Budget (Stunden)"><Input inputMode="decimal" value={v.budget_hours} onChange={(e) => up("budget_hours", e.target.value)} /></Field>
        </div>
        {canManage && (
          <Field label="Projektteam">
            <Combo key={mem.length} options={staff.filter((s) => !mem.includes(s.value))} value={null} onChange={(x) => x && setMem([...mem, x])} placeholder="Person hinzufügen" />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {mem.map((m) => (
                <span key={m} className="inline-flex items-center gap-1 rounded-md bg-surface-3 px-2 py-0.5 text-xs">
                  {staff.find((s) => s.value === m)?.label ?? "…"}
                  <button type="button" onClick={() => setMem(mem.filter((x) => x !== m))} aria-label="Entfernen"><X className="size-3" /></button>
                </span>
              ))}
              {!mem.length && <span className="text-xs text-subtle"><Plus className="inline size-3" /> Mitglieder dürfen Aufgaben bearbeiten</span>}
            </div>
          </Field>
        )}
        {canFinance && canManage && (
          <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
            <p className="text-xs font-semibold uppercase tracking-[0.05em] text-subtle sm:col-span-2">Finanzen</p>
            <Field label="Budget (CHF)"><Input inputMode="decimal" value={fin.budget_chf} onChange={(e) => setFin({ ...fin, budget_chf: e.target.value })} /></Field>
            <div className="flex items-end pb-1.5"><Checkbox label="Festpreis" checked={fin.fixed_price} onChange={(e) => setFin({ ...fin, fixed_price: e.target.checked })} /></div>
          </div>
        )}
        {err && <p className="rounded-md bg-[var(--tone-red-bg)] px-3 py-2 text-sm text-[var(--tone-red-fg)]">{err}</p>}
      </div>
    </Sheet>
  );
}

export function NewProjectButton({ customerId, canFinance }: { customerId?: string; canFinance: boolean }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}><Plus /> Projekt</Button>
      {open && <ProjectSheet open={open} onOpenChange={setOpen} project={null} customerId={customerId} canManage canFinance={canFinance} />}
    </>
  );
}
