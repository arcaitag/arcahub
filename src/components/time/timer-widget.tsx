"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pause, Play, Square, Trash2, Timer } from "lucide-react";
import { toast } from "sonner";
import { discardTimer, pauseTimer } from "@/lib/actions/shell";
import { useShell } from "@/components/app/shell-context";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/menu";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm";
import type { RunningTimer } from "@/lib/data/shell";
import { cn } from "@/lib/utils";

export function elapsedSeconds(t: Pick<RunningTimer, "started_at" | "paused_at" | "paused_seconds">, now = Date.now()) {
  const end = t.paused_at ? new Date(t.paused_at).getTime() : now;
  return Math.max(0, Math.floor((end - new Date(t.started_at).getTime()) / 1000) - (t.paused_seconds ?? 0));
}

export function fmtClock(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function useElapsed(t: RunningTimer | null) {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    if (!t || t.paused_at) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [t]);
  return t ? elapsedSeconds(t, now) : 0;
}

export function useStopTimer(timer: RunningTimer | null) {
  const { openTimeEntry } = useShell();
  return React.useCallback(() => {
    if (!timer) return;
    const sec = elapsedSeconds(timer);
    const start = new Date(timer.started_at);
    const zurich = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const parts = Object.fromEntries(zurich.formatToParts(start).map((x) => [x.type, x.value]));
    openTimeEntry({
      customer_id: timer.customer_id,
      ticket_id: timer.ticket_id,
      project_id: timer.project_id,
      activity: timer.activity,
      entry_date: `${parts.year}-${parts.month}-${parts.day}`,
      duration_minutes: Math.max(1, Math.round(sec / 60)),
      fromTimer: true,
    });
  }, [timer, openTimeEntry]);
}

export function TimerWidget({ timer }: { timer: RunningTimer | null }) {
  const router = useRouter();
  const sec = useElapsed(timer);
  const stop = useStopTimer(timer);
  const [busy, setBusy] = React.useState(false);
  if (!timer) return null;
  const paused = !!timer.paused_at;
  const label = timer.ticket_number ? `ARCA-${timer.ticket_number}` : timer.project_name ?? timer.customer_name ?? "Stoppuhr";

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      router.refresh();
    } catch {
      toast.error("Aktion fehlgeschlagen");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex h-8 items-center gap-2 rounded-md border px-2.5 text-sm tabular transition-colors",
            paused ? "border-border bg-surface text-muted" : "border-transparent bg-brand-soft text-brand-soft-fg",
          )}
          aria-label="Laufende Stoppuhr"
        >
          <span className="relative flex size-2">
            {!paused && <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand opacity-50" />}
            <span className={cn("relative inline-flex size-2 rounded-full", paused ? "bg-subtle" : "bg-brand")} />
          </span>
          <span className="font-medium">{fmtClock(sec)}</span>
          <span className="hidden max-w-[140px] truncate text-xs opacity-80 xl:inline">{label}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[320px] p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-surface-3 text-muted">
            <Timer className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-2xl font-semibold tabular leading-8">{fmtClock(sec)}</p>
            <p className="text-xs text-subtle">{paused ? "Pausiert" : "Läuft"}</p>
          </div>
        </div>
        <div className="mt-3 space-y-1 text-sm">
          {timer.customer_name && <p className="text-muted">{timer.customer_name}</p>}
          {timer.ticket_number && (
            <Link href={`/tickets/${timer.ticket_number}`} className="block truncate text-fg hover:text-brand">
              ARCA-{timer.ticket_number} {timer.ticket_subject}
            </Link>
          )}
          {timer.project_name && <p className="truncate">{timer.project_name}</p>}
          {timer.activity && <p className="line-clamp-2 text-xs text-subtle">{timer.activity}</p>}
        </div>
        <div className="mt-4 flex gap-2">
          <Button variant="primary" className="flex-1" onClick={stop} disabled={busy}>
            <Square className="fill-current" /> Stoppen und buchen
          </Button>
          <Button size="icon" onClick={() => run(pauseTimer)} disabled={busy} aria-label={paused ? "Fortsetzen" : "Pausieren"}>
            {paused ? <Play /> : <Pause />}
          </Button>
          <ConfirmDialog
            title="Stoppuhr verwerfen?"
            description="Die gemessene Zeit wird nicht gebucht."
            confirmLabel="Verwerfen"
            destructive
            onConfirm={() => run(discardTimer)}
            trigger={
              <Button size="icon" variant="danger" disabled={busy} aria-label="Verwerfen">
                <Trash2 />
              </Button>
            }
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
