"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { useShell } from "@/components/app/shell-context";
import { useEditEntry } from "@/components/time/entry-list";
import { addDays, fmtMinutes, todayCH } from "@/lib/format";
import type { TimeRow } from "@/lib/data/time";
import { cn } from "@/lib/utils";

const WD = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

export function WeekNav({ week, person, people }: { week: string; person: string; people?: { id: string; full_name: string }[] }) {
  const router = useRouter();
  const { openTimeEntry, userId } = useShell();
  const go = (w: string, p = person) => router.push(`/zeiterfassung?woche=${w}${p && p !== userId ? `&person=${p}` : ""}`);
  const kw = isoWeek(week);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="icon-sm" variant="ghost" onClick={() => go(addDays(week, -7))} aria-label="Vorherige Woche"><ChevronLeft /></Button>
      <Button size="icon-sm" variant="ghost" onClick={() => go(addDays(week, 7))} aria-label="Nächste Woche"><ChevronRight /></Button>
      <span className="text-base font-semibold">KW {kw}</span>
      <span className="text-sm text-muted">{fmtShort(week)} – {fmtShort(addDays(week, 6))}</span>
      <Button size="sm" variant="ghost" onClick={() => router.push(`/zeiterfassung${person && person !== userId ? `?person=${person}` : ""}`)}>Diese Woche</Button>
      {people && (
        <Select value={person} onChange={(e) => go(week, e.target.value)} className="ml-2 w-[200px]" aria-label="Person">
          {people.map((p) => <option key={p.id} value={p.id}>{p.full_name}{p.id === userId ? " (ich)" : ""}</option>)}
        </Select>
      )}
      <Button variant="primary" className="ml-auto" onClick={() => openTimeEntry({ entry_date: todayCH() >= week && todayCH() <= addDays(week, 6) ? todayCH() : week })}><Plus /> Zeit erfassen</Button>
    </div>
  );
}

export function WeekGrid({ week, rows }: { week: string; rows: TimeRow[] }) {
  const edit = useEditEntry();
  const { openTimeEntry } = useShell();
  const today = todayCH();
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  return (
    <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-7">
      {days.map((d, i) => {
        const list = rows.filter((r) => r.entry_date === d).sort((a, b) => (a.start_time ?? "99").localeCompare(b.start_time ?? "99"));
        const total = list.reduce((s, r) => s + r.duration_minutes, 0);
        return (
          <div key={d} className={cn("flex flex-col bg-surface sm:min-h-[220px]", i >= 5 && "bg-surface-2/60")}>
            <div className={cn("flex items-baseline justify-between border-b border-border px-2.5 py-2", d === today && "bg-brand-soft")}>
              <span className="text-sm font-medium">{WD[i]} <span className="text-muted">{Number(d.slice(8))}.{Number(d.slice(5, 7))}.</span></span>
              <span className="text-xs tabular text-subtle">{total ? fmtMinutes(total) : ""}</span>
            </div>
            <div className="flex flex-1 flex-col gap-1.5 p-1.5">
              {list.map((e) => (
                <button key={e.id} type="button" onClick={() => edit(e)} className={cn("rounded-md border border-border bg-surface px-2 py-1.5 text-left shadow-xs hover:border-border-strong", !e.billable && "border-dashed")}>
                  <div className="flex items-center justify-between text-[11px] text-subtle"><span className="tabular">{e.start_time ?? ""}</span><span className="tabular font-medium text-fg">{fmtMinutes(e.duration_minutes).replace(" h", "")}</span></div>
                  <p className="truncate text-xs font-medium">{e.customer_name}</p>
                  <p className="line-clamp-2 text-[11px] text-muted">{e.ticket_number ? `ARCA-${e.ticket_number} · ` : ""}{e.activity}</p>
                </button>
              ))}
              <button type="button" onClick={() => openTimeEntry({ entry_date: d })} className="mt-auto flex items-center justify-center gap-1 rounded-md py-1 text-xs text-subtle hover:bg-surface-3 hover:text-fg focus:opacity-100 sm:opacity-0 [div:hover>&]:opacity-100">
                <Plus className="size-3.5" /><span className="sm:hidden">Zeit erfassen</span>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function fmtShort(d: string) { return `${d.slice(8)}.${d.slice(5, 7)}.${d.slice(0, 4)}`; }
function isoWeek(d: string) {
  const date = new Date(d + "T12:00:00Z");
  const day = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - day + 3);
  const firstThu = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((date.getTime() - firstThu.getTime()) / 864e5 - 3 + ((firstThu.getUTCDay() + 6) % 7)) / 7);
}
