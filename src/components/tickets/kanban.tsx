"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DndContext, PointerSensor, KeyboardSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, DragOverlay } from "@dnd-kit/core";
import { PriorityLabel, SlaHint } from "@/components/tickets/badges";
import { Avatar } from "@/components/ui/misc";
import { moveTicketStatus } from "@/lib/actions/tickets";
import { TICKET_STATUS } from "@/lib/labels";
import type { TicketRow } from "@/lib/data/tickets";
import { cn } from "@/lib/utils";

const COLUMNS = ["neu", "zugewiesen", "in_bearbeitung", "warten_kunde", "warten_drittanbieter", "geplant", "geloest"];

function Card({ t, dragging }: { t: TicketRow; dragging?: boolean }) {
  return (
    <div className={cn("rounded-md border border-border bg-surface p-2.5 shadow-xs", dragging && "rotate-1 shadow-pop")}>
      <div className="flex items-center justify-between gap-2">
        <Link href={`/tickets/${t.number}`} className="text-xs font-medium tabular text-subtle hover:text-brand">
          ARCA-{t.number}
        </Link>
        {t.assignee_initials && <Avatar initials={t.assignee_initials} className="size-5 text-[9px]" title={t.assignee_name ?? undefined} />}
      </div>
      <p className="mt-1 line-clamp-2 text-sm font-medium leading-5">{t.subject}</p>
      <p className="mt-1 truncate text-xs text-subtle">{t.customer_name}</p>
      <div className="mt-2 flex items-center justify-between">
        <PriorityLabel priority={t.priority} className="text-xs" />
        <SlaHint dueAt={t.due_at} status={t.status} />
      </div>
    </div>
  );
}

function Draggable({ t, disabled }: { t: TicketRow; disabled: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: t.id, data: { status: t.status }, disabled });
  return (
    <div ref={setNodeRef} {...attributes} {...listeners} className={cn("touch-none", isDragging && "opacity-30", !disabled && "cursor-grab active:cursor-grabbing")}>
      <Card t={t} />
    </div>
  );
}

function Column({ status, items, canEdit }: { status: string; items: TicketRow[]; canEdit: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const s = TICKET_STATUS[status];
  return (
    <div className="flex w-[272px] shrink-0 flex-col">
      <div className="mb-2 flex items-center gap-2 px-1">
        <span className="size-2 rounded-full" style={{ background: `var(--tone-${s.tone}-dot)` }} />
        <span className="text-xs font-semibold text-muted">{s.label}</span>
        <span className="text-xs tabular text-subtle">{items.length}</span>
      </div>
      <div ref={setNodeRef} className={cn("flex min-h-[200px] flex-1 flex-col gap-2 rounded-lg bg-surface-3/60 p-2 transition-colors", isOver && "bg-brand-soft/60 ring-1 ring-brand/30")}>
        {items.map((t) => (
          <Draggable key={t.id} t={t} disabled={!canEdit} />
        ))}
      </div>
    </div>
  );
}

export function TicketKanban({ rows, canEdit }: { rows: TicketRow[]; canEdit: boolean }) {
  const router = useRouter();
  const [items, setItems] = React.useState(rows);
  const [active, setActive] = React.useState<TicketRow | null>(null);
  React.useEffect(() => setItems(rows), [rows]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));

  const onEnd = async (e: DragEndEvent) => {
    setActive(null);
    const to = e.over?.id as string | undefined;
    const t = items.find((x) => x.id === e.active.id);
    if (!t || !to || t.status === to) return;
    const prev = items;
    setItems((xs) => xs.map((x) => (x.id === t.id ? { ...x, status: to } : x)));
    const r = await moveTicketStatus(t.id, to);
    if (!r.ok) {
      setItems(prev);
      toast.error(r.error);
    } else {
      toast.success(`ARCA-${t.number}: ${TICKET_STATUS[to].label}`);
      router.refresh();
    }
  };

  return (
    <DndContext id="ticket-kanban" sensors={sensors} onDragStart={(e) => setActive(items.find((x) => x.id === e.active.id) ?? null)} onDragEnd={onEnd} onDragCancel={() => setActive(null)}>
      <div className="flex gap-3 overflow-x-auto p-3">
        {COLUMNS.map((s) => (
          <Column key={s} status={s} items={items.filter((t) => t.status === s)} canEdit={canEdit} />
        ))}
      </div>
      <DragOverlay>{active ? <Card t={active} dragging /> : null}</DragOverlay>
    </DndContext>
  );
}
