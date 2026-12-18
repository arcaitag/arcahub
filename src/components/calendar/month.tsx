"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/input";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { ConfirmDialog } from "@/components/ui/confirm";
import { deleteEvent, saveEvent } from "@/lib/actions/calendar";
import { lookupCustomers, lookupCustomerRelations } from "@/lib/actions/lookups";
import { addDays, fmtLongDate, isoToZurichLocal, todayCH, weekStart } from "@/lib/format";
import type { CalItem } from "@/lib/data/calendar";
import { cn } from "@/lib/utils";

const KIND: Record<CalItem["kind"], { label: string; cls: string; dot: string }> = {
  termin: { label: "Termin", cls: "bg-[var(--tone-blue-bg)] text-[var(--tone-blue-fg)]", dot: "bg-[var(--tone-blue-dot)]" },
  ticket: { label: "Ticket", cls: "bg-brand-soft text-brand-soft-fg", dot: "bg-brand" },
  wartung: { label: "Wartung", cls: "bg-[var(--tone-violet-bg)] text-[var(--tone-violet-fg)]", dot: "bg-[var(--tone-violet-dot)]" },
  meilenstein: { label: "Meilenstein", cls: "bg-[var(--tone-amber-bg)] text-[var(--tone-amber-fg)]", dot: "bg-[var(--tone-amber-dot)]" },
  frist: { label: "Frist", cls: "bg-[var(--tone-orange-bg)] text-[var(--tone-orange-fg)]", dot: "bg-[var(--tone-orange-dot)]" },
};
const WD = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

export function MonthCalendar({ month, items, userId }: { month: string; items: CalItem[]; userId: string }) {
  const router = useRouter();
  const [mineOnly, setMineOnly] = React.useState(false);
  const [kinds, setKinds] = React.useState<Set<string>>(new Set(Object.keys(KIND)));
  const [day, setDay] = React.useState<string | null>(null);
  const [edit, setEdit] = React.useState<{ date: string; ev?: CalItem["event"] } | null>(null);
  const today = todayCH();
  const first = month + "-01";
  const start = weekStart(first);
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const lastRow = days.slice(35).every((d) => d.slice(0, 7) !== month) ? 35 : 42;
  const shown = items.filter((i) => kinds.has(i.kind) && (!mineOnly || i.mine));
  const byDay = new Map<string, CalItem[]>();
  for (const i of shown) byDay.set(i.date, [...(byDay.get(i.date) ?? []), i]);
  const [y, m] = month.split("-").map(Number);
  const nav = (delta: number) => {
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    router.push(`/kalender?monat=${d.toISOString().slice(0, 7)}`);
  };

  return (
    <div className="rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
        <div className="flex items-center gap-1">
          <Button size="icon-sm" variant="ghost" onClick={() => nav(-1)} aria-label="Vorheriger Monat"><ChevronLeft /></Button>
          <Button size="icon-sm" variant="ghost" onClick={() => nav(1)} aria-label="Nächster Monat"><ChevronRight /></Button>
        </div>
        <h2 className="min-w-[150px] text-base font-semibold">{MONTHS[m - 1]} {y}</h2>
        <Button size="sm" variant="ghost" onClick={() => router.push("/kalender")}>Heute</Button>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {(Object.keys(KIND) as CalItem["kind"][]).map((k) => (
            <button key={k} type="button" onClick={() => setKinds((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; })}
              className={cn("rounded-md px-2 py-0.5 text-xs font-medium transition-opacity", KIND[k].cls, !kinds.has(k) && "opacity-35")}>{KIND[k].label}</button>
          ))}
          <label className="ml-2 flex items-center gap-1.5 text-sm text-muted"><input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} className="accent-[var(--brand)]" /> Nur meine</label>
          <Button size="sm" variant="primary" onClick={() => setEdit({ date: day ?? (today.slice(0, 7) === month ? today : first) })}><Plus /> Termin</Button>
        </div>
      </div>
      <div className="grid grid-cols-7 border-b border-border text-xs font-medium text-subtle">
        {WD.map((d) => <div key={d} className="px-2 py-1.5">{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {days.slice(0, lastRow).map((d, i) => {
          const list = byDay.get(d) ?? [];
          const other = d.slice(0, 7) !== month;
          return (
            <button key={d} type="button" onClick={() => setDay(d)}
              className={cn("flex min-h-[52px] flex-col gap-1 border-b sm:min-h-[112px] border-border p-1.5 text-left align-top hover:bg-surface-2", i % 7 !== 6 && "border-r", other && "bg-surface-2/60", (i % 7 >= 5) && !other && "bg-surface-2/30")}>
              <span className={cn("ml-auto flex size-6 items-center justify-center rounded-full text-xs tabular", d === today ? "bg-brand font-semibold text-brand-fg" : other ? "text-subtle" : "text-muted")}>{Number(d.slice(8))}</span>
              {list.length > 0 && (
                <span className="flex flex-wrap justify-center gap-0.5 sm:hidden" aria-label={`${list.length} Einträge`}>
                  {list.slice(0, 4).map((it) => <span key={it.id} className={cn("size-1.5 rounded-full", KIND[it.kind].dot)} />)}
                </span>
              )}
              {list.slice(0, 3).map((it) => (
                <span key={it.id} className={cn("hidden truncate rounded px-1.5 py-0.5 text-[11px] leading-4 sm:block", KIND[it.kind].cls)}>{it.time ? `${it.time} ` : ""}{it.title}</span>
              ))}
              {list.length > 3 && <span className="hidden px-1 text-[11px] text-subtle sm:block">+{list.length - 3} weitere</span>}
            </button>
          );
        })}
      </div>

      {/* Handy: Agenda des Monats unter dem Kalender */}
      <div className="sm:hidden">
        {days.slice(0, lastRow).filter((d) => d.slice(0, 7) === month && (byDay.get(d) ?? []).length > 0).map((d) => (
          <div key={d} className="border-b border-border last:border-0">
            <button type="button" onClick={() => setDay(d)} className={cn("flex w-full items-center justify-between bg-surface-2 px-3 py-1.5 text-left text-xs font-medium", d === today ? "text-brand" : "text-muted")}>
              {fmtLongDate(d)}
            </button>
            <ul>
              {(byDay.get(d) ?? []).map((it) => (
                <li key={it.id} className="flex items-start gap-2.5 px-3 py-2">
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", KIND[it.kind].dot)} />
                  <div className="min-w-0 flex-1">
                    {it.href ? <Link href={it.href} className="block truncate text-sm font-medium">{it.title}</Link> : (
                      <button type="button" className="block max-w-full truncate text-left text-sm font-medium" onClick={() => it.event && setEdit({ date: d, ev: it.event })}>{it.title}</button>
                    )}
                    <p className="text-xs text-subtle">{KIND[it.kind].label} · {it.time ? `${it.time}${it.end ? `–${it.end}` : ""}` : "ganztägig"}{it.owner ? ` · ${it.owner}` : ""}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <Sheet open={!!day} onOpenChange={(o) => !o && setDay(null)} title={day ? fmtLongDate(day) : ""} width="sm"
        footer={<Button variant="primary" onClick={() => { setEdit({ date: day! }); }}><Plus /> Termin an diesem Tag</Button>}>
        <ul className="space-y-2">
          {(day ? byDay.get(day) ?? [] : []).map((it) => (
            <li key={it.id} className="rounded-md border border-border p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium", KIND[it.kind].cls)}>{KIND[it.kind].label}</span>
                <span className="text-xs tabular text-subtle">{it.time ? `${it.time}${it.end ? `–${it.end}` : ""}` : "ganztägig"}</span>
              </div>
              {it.href ? <Link href={it.href} className="mt-1 block text-sm font-medium hover:text-brand">{it.title}</Link> : (
                <button type="button" className="mt-1 block text-left text-sm font-medium hover:text-brand" onClick={() => it.event && setEdit({ date: day!, ev: it.event })}>{it.title}</button>
              )}
              {it.owner && <p className="text-xs text-subtle">{it.owner}</p>}
              {it.event?.location && <p className="text-xs text-subtle">{it.event.location}</p>}
            </li>
          ))}
          {day && !(byDay.get(day) ?? []).length && <p className="text-sm text-subtle">Keine Einträge</p>}
        </ul>
      </Sheet>
      {edit && <EventSheet key={edit.ev?.id ?? edit.date} date={edit.date} ev={edit.ev} canEdit={!edit.ev || edit.ev.user_id === userId} onClose={() => setEdit(null)} />}
    </div>
  );
}

function EventSheet({ date, ev, canEdit, onClose }: { date: string; ev?: CalItem["event"]; canEdit: boolean; onClose: () => void }) {
  const router = useRouter();
  const sl = ev ? isoToZurichLocal(ev.starts_at) : "";
  const el = ev ? isoToZurichLocal(ev.ends_at) : "";
  const [v, setV] = React.useState({
    title: ev?.title ?? "", date: ev ? sl.slice(0, 10) : date, end_date: ev ? el.slice(0, 10) : date, start: ev && !ev.all_day ? sl.slice(11, 16) : "09:00", end: ev && !ev.all_day ? el.slice(11, 16) : "10:00",
    all_day: ev?.all_day ?? false, customer_id: ev?.customer_id ?? null, ticket_id: ev?.ticket_id ?? null, location: ev?.location ?? "", notes: ev?.notes ?? "",
  });
  const [customers, setCustomers] = React.useState<ComboOption[]>([]);
  const [tickets, setTickets] = React.useState<ComboOption[]>([]);
  const [err, setErr] = React.useState<string | null>(null);
  const up = (k: keyof typeof v, val: unknown) => setV((s) => ({ ...s, [k]: val }));
  React.useEffect(() => { lookupCustomers().then(setCustomers); }, []);
  React.useEffect(() => { if (v.customer_id) lookupCustomerRelations(v.customer_id).then((r) => setTickets(r.tickets)); else setTickets([]); }, [v.customer_id]);
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title={ev ? "Termin" : "Neuer Termin"}
      footer={canEdit ? (
        <>
          {ev && <ConfirmDialog title="Termin löschen?" confirmLabel="Löschen" destructive onConfirm={async () => { const r = await deleteEvent(ev.id); if (!r.ok) return toast.error(r.error); onClose(); router.refresh(); }} trigger={<Button variant="ghost" className="mr-auto text-[var(--tone-red-fg)]"><Trash2 /> Löschen</Button>} />}
          <Button variant="ghost" onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" onClick={async () => { const r = await saveEvent(ev?.id ?? null, v); if (!r.ok) return setErr(r.error); toast.success("Termin gespeichert"); onClose(); router.refresh(); }}>Speichern</Button>
        </>
      ) : <Button onClick={onClose}>Schliessen</Button>}>
      <fieldset disabled={!canEdit} className="space-y-4">
        <Field label="Titel"><Input autoFocus value={v.title} onChange={(e) => up("title", e.target.value)} maxLength={200} /></Field>
        <Checkbox label="Ganztägig" checked={v.all_day} onChange={(e) => up("all_day", e.target.checked)} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Beginn"><Input type="date" value={v.date} onChange={(e) => setV((s) => ({ ...s, date: e.target.value, end_date: s.end_date < e.target.value ? e.target.value : s.end_date }))} /></Field>
          <Field label="Ende"><Input type="date" value={v.end_date} min={v.date} onChange={(e) => up("end_date", e.target.value)} /></Field>
          {!v.all_day && <Field label="Von"><Input type="time" value={v.start} onChange={(e) => up("start", e.target.value)} /></Field>}
          {!v.all_day && <Field label="Bis"><Input type="time" value={v.end} onChange={(e) => up("end", e.target.value)} /></Field>}
        </div>
        <Field label="Kunde"><Combo options={customers} value={v.customer_id} onChange={(x) => setV((s) => ({ ...s, customer_id: x, ticket_id: null }))} placeholder="–" disabled={!canEdit} /></Field>
        <Field label="Ticket"><Combo options={tickets} value={v.ticket_id} onChange={(x) => up("ticket_id", x)} placeholder="–" disabled={!canEdit || !v.customer_id} /></Field>
        <Field label="Ort"><Input value={v.location} onChange={(e) => up("location", e.target.value)} /></Field>
        <Field label="Notizen"><Textarea rows={3} value={v.notes} onChange={(e) => up("notes", e.target.value)} /></Field>
        {err && <p className="rounded-md bg-[var(--tone-red-bg)] px-3 py-2 text-sm text-[var(--tone-red-fg)]">{err}</p>}
      </fieldset>
    </Sheet>
  );
}
