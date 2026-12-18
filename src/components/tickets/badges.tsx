import { Badge } from "@/components/ui/badge";
import { PRIORITY, TICKET_STATUS } from "@/lib/labels";
import { cn } from "@/lib/utils";

export function StatusBadge({ status }: { status: string }) {
  const s = TICKET_STATUS[status] ?? { label: status, tone: "gray" as const };
  return <Badge tone={s.tone} dot>{s.label}</Badge>;
}

const BARS: Record<string, number> = { tief: 1, normal: 2, hoch: 3, kritisch: 4 };

export function PriorityLabel({ priority, className }: { priority: string; className?: string }) {
  const p = PRIORITY[priority] ?? { label: priority, tone: "gray" as const, level: 1 };
  const n = BARS[priority] ?? 1;
  const color = priority === "kritisch" ? "var(--tone-red-dot)" : priority === "hoch" ? "var(--tone-orange-dot)" : "var(--fg-subtle)";
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm", priority === "kritisch" ? "font-medium text-[var(--tone-red-fg)]" : "text-muted", className)}>
      <span className="flex h-3 items-end gap-[2px]" aria-hidden>
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className="w-[3px] rounded-[1px]" style={{ height: `${i * 3}px`, background: i <= n ? color : "var(--border-strong)" }} />
        ))}
      </span>
      {p.label}
    </span>
  );
}

export function SlaHint({ dueAt, status, resolvedAt }: { dueAt: string | null; status: string; resolvedAt?: string | null }) {
  if (!dueAt || ["geloest", "abgeschlossen", "storniert"].includes(status) || resolvedAt) return null;
  const diff = new Date(dueAt).getTime() - Date.now();
  const h = Math.round(diff / 36e5);
  if (diff < 0) return <span className="text-xs font-medium text-[var(--tone-red-fg)]">SLA überschritten</span>;
  if (h <= 4) return <span className="text-xs font-medium text-[var(--tone-amber-fg)]">SLA in {Math.max(1, h)} h</span>;
  return null;
}

export const ticketRef = (n: number) => `ARCA-${n}`;
