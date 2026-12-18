"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, X, Monitor, FileText, BookOpen, Paperclip, Download, Eye, EyeOff, Trash2, Loader2, Check, Clock, Pencil, ListChecks, GitBranch } from "lucide-react";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/misc";
import { Tooltip } from "@/components/ui/menu";
import { ConfirmDialog } from "@/components/ui/confirm";
import { StatusBadge } from "@/components/tickets/badges";
import { useShell } from "@/components/app/shell-context";
import { addChecklistItem, deleteChecklistItem, deleteFile, linkAsset, linkDocument, setFileShared, toggleChecklistItem, uploadTicketFiles } from "@/lib/actions/tickets";
import { deleteTimeEntry } from "@/lib/actions/time";
import { lookupCustomerRelations, lookupDocuments } from "@/lib/actions/lookups";
import { ASSET_CATEGORY, BILLING_STATUS } from "@/lib/labels";
import { fmtDate, fmtMinutes } from "@/lib/format";
import { cn } from "@/lib/utils";

export function Section({ title, icon: Icon, action, children, count }: { title: string; icon?: React.ComponentType<{ className?: string }>; action?: React.ReactNode; children: React.ReactNode; count?: number }) {
  return (
    <section className="border-b border-border px-4 py-3 last:border-0">
      <div className="mb-2 flex items-center gap-2">
        {Icon && <Icon className="size-3.5 text-subtle" />}
        <h3 className="text-xs font-semibold uppercase tracking-[0.05em] text-subtle">{title}</h3>
        {count != null && count > 0 && <span className="text-xs tabular text-subtle">{count}</span>}
        <div className="ml-auto">{action}</div>
      </div>
      {children}
    </section>
  );
}

function useRun() {
  const router = useRouter();
  return async (p: Promise<{ ok: boolean; error?: string }>, ok?: string) => {
    const r = await p;
    if (!r.ok) toast.error((r as { error: string }).error);
    else {
      if (ok) toast.success(ok);
      router.refresh();
    }
  };
}

// ---------------------------------------------------------------- Checkliste
export function Checklist({ ticketId, items, canEdit }: { ticketId: string; items: { id: string; label: string; is_done: boolean }[]; canEdit: boolean }) {
  const run = useRun();
  const [label, setLabel] = React.useState("");
  const done = items.filter((i) => i.is_done).length;
  return (
    <div className="rounded-lg border border-border bg-surface">
      <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
        <ListChecks className="size-4 text-subtle" />
        <h3 className="text-sm font-semibold">Checkliste</h3>
        {items.length > 0 && <span className="text-xs tabular text-subtle">{done} / {items.length}</span>}
        {items.length > 0 && <Progress value={(done / items.length) * 100} tone="green" className="ml-auto w-32" />}
      </div>
      <ul className="divide-y divide-border">
        {items.map((i) => (
          <li key={i.id} className="group flex items-center gap-2.5 px-4 py-2">
            <input type="checkbox" className="size-4 accent-[var(--tone-green-dot)]" checked={i.is_done} disabled={!canEdit} onChange={(e) => run(toggleChecklistItem(i.id, e.target.checked))} aria-label={i.label} />
            <span className={cn("flex-1 text-sm", i.is_done && "text-subtle line-through")}>{i.label}</span>
            {canEdit && (
              <button type="button" className="text-subtle opacity-0 hover:text-fg group-hover:opacity-100" aria-label="Entfernen" onClick={() => run(deleteChecklistItem(i.id))}>
                <X className="size-3.5" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <form
          className="flex gap-2 px-4 py-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!label.trim()) return;
            run(addChecklistItem(ticketId, label)).then(() => setLabel(""));
          }}
        >
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Punkt hinzufügen" className="h-7" maxLength={300} />
          <Button type="submit" size="sm" disabled={!label.trim()}>
            <Plus /> Hinzufügen
          </Button>
        </form>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Geräte
export function AssetsPanel({ ticketId, customerId, assets, canEdit }: { ticketId: string; customerId: string; assets: { id: string; name: string; inventory_number: string; category: string; ip_address: string | null }[]; canEdit: boolean }) {
  const run = useRun();
  const [opts, setOpts] = React.useState<ComboOption[] | null>(null);
  const [adding, setAdding] = React.useState(false);
  React.useEffect(() => {
    if (adding && !opts) lookupCustomerRelations(customerId).then((r) => setOpts(r.assets));
  }, [adding, opts, customerId]);
  return (
    <Section title="Geräte" icon={Monitor} count={assets.length} action={canEdit && <Button variant="ghost" size="icon-sm" onClick={() => setAdding((a) => !a)} aria-label="Gerät verknüpfen"><Plus /></Button>}>
      {adding && (
        <Combo options={(opts ?? []).filter((o) => !assets.some((a) => a.id === o.value))} value={null} placeholder={opts ? "Gerät wählen" : "Lädt …"} onChange={(v) => v && run(linkAsset(ticketId, v, true)).then(() => setAdding(false))} />
      )}
      {assets.length === 0 && !adding && <p className="text-xs text-subtle">Keine Geräte verknüpft</p>}
      <ul className="mt-1 space-y-1">
        {assets.map((a) => (
          <li key={a.id} className="group flex items-center gap-2 text-sm">
            <Link href={`/inventar/${a.id}`} className="min-w-0 flex-1 truncate hover:text-brand">
              {a.name}
            </Link>
            <span className="shrink-0 text-xs text-subtle">{a.ip_address ?? ASSET_CATEGORY[a.category] ?? a.inventory_number}</span>
            {canEdit && (
              <button type="button" className="text-subtle opacity-0 hover:text-fg group-hover:opacity-100" aria-label="Verknüpfung entfernen" onClick={() => run(linkAsset(ticketId, a.id, false))}>
                <X className="size-3.5" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

// ---------------------------------------------------------------- Dokumentation
export function DocsPanel({ ticketId, customerId, docs, canEdit }: { ticketId: string; customerId: string; docs: { id: string; title: string; space: string }[]; canEdit: boolean }) {
  const run = useRun();
  const [opts, setOpts] = React.useState<ComboOption[] | null>(null);
  const [adding, setAdding] = React.useState(false);
  React.useEffect(() => {
    if (adding && !opts) lookupDocuments(customerId).then(setOpts);
  }, [adding, opts, customerId]);
  return (
    <Section title="Dokumentation" icon={FileText} count={docs.length} action={canEdit && <Button variant="ghost" size="icon-sm" onClick={() => setAdding((a) => !a)} aria-label="Dokument verknüpfen"><Plus /></Button>}>
      {adding && <Combo options={(opts ?? []).filter((o) => !docs.some((d) => d.id === o.value))} value={null} placeholder={opts ? "Dokument suchen" : "Lädt …"} onChange={(v) => v && run(linkDocument(ticketId, v, true)).then(() => setAdding(false))} />}
      {docs.length === 0 && !adding && <p className="text-xs text-subtle">Keine Dokumente verknüpft</p>}
      <ul className="mt-1 space-y-1">
        {docs.map((d) => (
          <li key={d.id} className="group flex items-center gap-2 text-sm">
            {d.space === "kb" ? <BookOpen className="size-3.5 shrink-0 text-subtle" /> : <FileText className="size-3.5 shrink-0 text-subtle" />}
            <Link href={d.space === "kb" ? `/wissen/${d.id}` : `/dokumentation/${d.id}`} className="min-w-0 flex-1 truncate hover:text-brand">
              {d.title}
            </Link>
            {canEdit && (
              <button type="button" className="text-subtle opacity-0 hover:text-fg group-hover:opacity-100" aria-label="Verknüpfung entfernen" onClick={() => run(linkDocument(ticketId, d.id, false))}>
                <X className="size-3.5" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

// ---------------------------------------------------------------- Dateien
const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function FilesPanel({ ticketId, files, canEdit, meId }: { ticketId: string; files: { id: string; file_name: string; mime_type: string; size_bytes: number; is_internal: boolean; uploaded_by: string | null }[]; canEdit: boolean; meId: string }) {
  const run = useRun();
  const [busy, setBusy] = React.useState(false);
  const images = files.filter((f) => f.mime_type.startsWith("image/"));
  return (
    <Section
      title="Dateien"
      icon={Paperclip}
      count={files.length}
      action={
        canEdit && (
          <label className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-surface-3" aria-label="Datei hochladen">
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
            <input
              type="file"
              multiple
              className="sr-only"
              onChange={async (e) => {
                const fd = new FormData();
                for (const f of Array.from(e.target.files ?? [])) fd.append("files", f);
                setBusy(true);
                await run(uploadTicketFiles(ticketId, fd), "Hochgeladen");
                setBusy(false);
              }}
            />
          </label>
        )
      }
    >
      {files.length === 0 && <p className="text-xs text-subtle">Keine Dateien. Screenshots lassen sich im Antwortfeld mit Ctrl+V einfügen.</p>}
      {images.length > 0 && (
        <div className="mb-2 grid grid-cols-3 gap-1.5">
          {images.slice(0, 6).map((f) => (
            <a key={f.id} href={`/api/dateien/${f.id}`} target="_blank" rel="noopener" className="block aspect-[4/3] overflow-hidden rounded border border-border bg-surface-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/dateien/${f.id}`} alt={f.file_name} className="size-full object-cover" loading="lazy" />
            </a>
          ))}
        </div>
      )}
      <ul className="space-y-1">
        {files.map((f) => (
          <li key={f.id} className="group flex items-center gap-2 text-sm">
            <a href={`/api/dateien/${f.id}?download=1`} className="min-w-0 flex-1 truncate hover:text-brand" title={f.file_name}>
              {f.file_name}
            </a>
            <span className="shrink-0 text-xs text-subtle">{kb(f.size_bytes)}</span>
            {canEdit ? (
              <Tooltip content={f.is_internal ? "Intern. Klicken, um im Kundenportal freizugeben" : "Im Kundenportal sichtbar. Klicken, um intern zu machen"}>
                <button type="button" onClick={() => run(setFileShared(f.id, f.is_internal))} className={cn("shrink-0", f.is_internal ? "text-subtle" : "text-[var(--tone-green-fg)]")} aria-label="Freigabe umschalten">
                  {f.is_internal ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                </button>
              </Tooltip>
            ) : null}
            <a href={`/api/dateien/${f.id}?download=1`} className="shrink-0 text-subtle hover:text-fg" aria-label="Herunterladen">
              <Download className="size-3.5" />
            </a>
            {canEdit && f.uploaded_by === meId && (
              <ConfirmDialog
                title="Datei löschen?"
                description={f.file_name}
                destructive
                confirmLabel="Löschen"
                onConfirm={() => run(deleteFile(f.id))}
                trigger={
                  <button type="button" className="shrink-0 text-subtle opacity-0 hover:text-[var(--tone-red-fg)] group-hover:opacity-100" aria-label="Löschen">
                    <Trash2 className="size-3.5" />
                  </button>
                }
              />
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

// ---------------------------------------------------------------- Unteraufgaben
export function SubtasksPanel({ subtasks, onNew, canEdit }: { subtasks: { id: string; number: number; subject: string; status: string }[]; onNew: () => void; canEdit: boolean }) {
  return (
    <Section title="Unteraufgaben" icon={GitBranch} count={subtasks.length} action={canEdit && <Button variant="ghost" size="icon-sm" onClick={onNew} aria-label="Unteraufgabe erstellen"><Plus /></Button>}>
      {subtasks.length === 0 && <p className="text-xs text-subtle">Keine Unteraufgaben</p>}
      <ul className="space-y-1.5">
        {subtasks.map((s) => (
          <li key={s.id} className="flex items-center gap-2 text-sm">
            <Link href={`/tickets/${s.number}`} className="min-w-0 flex-1 truncate hover:text-brand">
              <span className="tabular text-subtle">ARCA-{s.number}</span> {s.subject}
            </Link>
            <StatusBadge status={s.status} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

// ---------------------------------------------------------------- Zeiteinträge im Ticket
type TE = Record<string, unknown> & { id: string; user_id: string; entry_date: string; duration_minutes: number; activity: string; billable: boolean; billing_status: string; service_categories: { name: string } | null };

export function TicketTime({ entries, staff, meId, canEditOthers, ticketId, customerId }: { entries: TE[]; staff: { id: string; full_name: string; initials: string }[]; meId: string; canEditOthers: boolean; ticketId: string; customerId: string }) {
  const { openTimeEntry } = useShell();
  const run = useRun();
  const sMap = new Map(staff.map((s) => [s.id, s]));
  const total = entries.reduce((a, e) => a + e.duration_minutes, 0);
  const billable = entries.filter((e) => e.billable).reduce((a, e) => a + e.duration_minutes, 0);
  return (
    <div className="rounded-lg border border-border bg-surface">
      <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
        <Clock className="size-4 text-subtle" />
        <h3 className="text-sm font-semibold">Zeiterfassung</h3>
        <span className="text-xs text-subtle">
          {fmtMinutes(total)} total · {fmtMinutes(billable)} verrechenbar
        </span>
        <Button size="sm" className="ml-auto" onClick={() => openTimeEntry({ customer_id: customerId, ticket_id: ticketId })}>
          <Plus /> Zeit erfassen
        </Button>
      </div>
      {entries.length === 0 ? (
        <p className="px-4 py-5 text-center text-sm text-subtle">Noch keine Zeit auf diesem Ticket erfasst</p>
      ) : (
        <ul className="divide-y divide-border">
          {entries.map((e) => {
            const mine = e.user_id === meId;
            const editable = (mine || canEditOthers) && e.billing_status !== "verrechnet";
            return (
              <li key={e.id} className="group flex flex-wrap items-start gap-x-3 gap-y-1 px-4 py-2.5 text-sm sm:flex-nowrap">
                <span className="shrink-0 tabular text-subtle sm:w-20">{fmtDate(e.entry_date)}</span>
                <span className="w-8 shrink-0 text-xs font-medium text-muted" title={sMap.get(e.user_id)?.full_name}>
                  {sMap.get(e.user_id)?.initials ?? "–"}
                </span>
                <div className="order-last min-w-0 basis-full sm:order-none sm:flex-1 sm:basis-auto">
                  <p className="line-clamp-2">{e.activity}</p>
                  <p className="text-xs text-subtle">
                    {e.service_categories?.name ?? "–"}
                    {!e.billable && " · nicht verrechenbar"}
                  </p>
                </div>
                {e.billing_status !== "offen" && <Badge tone={BILLING_STATUS[e.billing_status]?.tone ?? "gray"}>{BILLING_STATUS[e.billing_status]?.label ?? e.billing_status}</Badge>}
                <span className="ml-auto w-14 shrink-0 text-right font-medium tabular sm:ml-0">{fmtMinutes(e.duration_minutes)}</span>
                <span className="flex w-12 shrink-0 justify-end gap-1 opacity-0 group-hover:opacity-100">
                  {editable && (
                    <>
                      <button type="button" aria-label="Bearbeiten" className="text-subtle hover:text-fg" onClick={() => openTimeEntry({ ...(e as object), id: e.id, locked: false })}>
                        <Pencil className="size-3.5" />
                      </button>
                      <ConfirmDialog
                        title="Zeiteintrag löschen?"
                        destructive
                        confirmLabel="Löschen"
                        onConfirm={() => run(deleteTimeEntry(e.id), "Gelöscht")}
                        trigger={
                          <button type="button" aria-label="Löschen" className="text-subtle hover:text-[var(--tone-red-fg)]">
                            <Trash2 className="size-3.5" />
                          </button>
                        }
                      />
                    </>
                  )}
                  {e.billing_status === "verrechnet" && <Check className="size-3.5 text-subtle" />}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
