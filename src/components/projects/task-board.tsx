"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DndContext, PointerSensor, KeyboardSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, DragOverlay } from "@dnd-kit/core";
import { Plus, Flag, Trash2, CalendarDays } from "lucide-react";
import { Avatar } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { ConfirmDialog } from "@/components/ui/confirm";
import { deleteTask, moveTask, saveTask, type TaskInput } from "@/lib/actions/projects";
import { TASK_STATUS } from "@/lib/labels";
import { fmtDate, todayCH } from "@/lib/format";
import type { TaskRow } from "@/lib/data/projects";
import { cn } from "@/lib/utils";

const COLS = ["offen", "in_arbeit", "review", "erledigt"] as const;

function TaskCard({ t, onOpen, dragging }: { t: TaskRow; onOpen?: () => void; dragging?: boolean }) {
  const over = t.due_date && t.status !== "erledigt" && t.due_date < todayCH();
  return (
    <div className={cn("rounded-md border border-border bg-surface p-2.5 shadow-xs", dragging && "rotate-1 shadow-pop", t.is_milestone && "border-l-2 border-l-brand")}>
      <button type="button" onClick={onOpen} className="block w-full text-left">
        <p className="flex items-start gap-1.5 text-sm font-medium leading-5">
          {t.is_milestone && <Flag className="mt-0.5 size-3.5 shrink-0 text-brand" aria-label="Meilenstein" />}
          <span className={cn(t.status === "erledigt" && "text-muted line-through")}>{t.title}</span>
        </p>
      </button>
      <div className="mt-2 flex items-center justify-between text-xs text-subtle">
        <span className={cn("flex items-center gap-1", over && "font-medium text-[var(--tone-red-fg)]")}>
          {t.due_date && <><CalendarDays className="size-3" /> {fmtDate(t.due_date)}</>}
          {t.estimate_hours ? <span className="ml-2">{t.estimate_hours} h</span> : null}
        </span>
        {t.assignee_initials && <Avatar initials={t.assignee_initials} className="size-5 text-[9px]" title={t.assignee_name ?? undefined} />}
      </div>
    </div>
  );
}

function DragTask({ t, disabled, onOpen }: { t: TaskRow; disabled: boolean; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: t.id, disabled });
  return (
    <div ref={setNodeRef} {...attributes} {...listeners} className={cn("touch-none", isDragging && "opacity-30", !disabled && "cursor-grab active:cursor-grabbing")}>
      <TaskCard t={t} onOpen={onOpen} />
    </div>
  );
}

function Column({ status, children, count, onAdd }: { status: string; children: React.ReactNode; count: number; onAdd?: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <div ref={setNodeRef} className={cn("flex min-h-[200px] w-[280px] shrink-0 flex-col rounded-lg bg-surface-2 p-2", isOver && "ring-2 ring-brand/30")}>
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="text-sm font-medium">{TASK_STATUS[status].label} <span className="ml-1 text-xs tabular text-subtle">{count}</span></span>
        {onAdd && <button type="button" onClick={onAdd} className="rounded p-0.5 text-subtle hover:bg-surface-3 hover:text-fg" aria-label="Aufgabe hinzufügen"><Plus className="size-4" /></button>}
      </div>
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}

export function TaskBoard({ projectId, tasks, canEdit, staff }: { projectId: string; tasks: TaskRow[]; canEdit: boolean; staff: ComboOption[] }) {
  const router = useRouter();
  const [items, setItems] = React.useState(tasks);
  const [active, setActive] = React.useState<TaskRow | null>(null);
  const [edit, setEdit] = React.useState<Partial<TaskRow> | null>(null);
  React.useEffect(() => setItems(tasks), [tasks]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));

  const onEnd = async (e: DragEndEvent) => {
    setActive(null);
    const to = e.over?.id as string | undefined;
    const t = items.find((x) => x.id === e.active.id);
    if (!to || !t || t.status === to) return;
    const sort = Math.max(0, ...items.filter((x) => x.status === to).map((x) => x.sort)) + 1;
    setItems((s) => s.map((x) => (x.id === t.id ? { ...x, status: to, sort } : x)));
    const r = await moveTask(projectId, t.id, to, sort);
    if (!r.ok) { toast.error(r.error); setItems(tasks); } else router.refresh();
  };

  return (
    <>
      <DndContext id="project-tasks" sensors={sensors} onDragStart={(e) => setActive(items.find((x) => x.id === e.active.id) ?? null)} onDragEnd={onEnd} onDragCancel={() => setActive(null)}>
        <div className="flex gap-3 overflow-x-auto pb-2">
          {COLS.map((c) => {
            const col = items.filter((x) => x.status === c).sort((a, b) => a.sort - b.sort);
            return (
              <Column key={c} status={c} count={col.length} onAdd={canEdit ? () => setEdit({ status: c }) : undefined}>
                {col.map((t) => <DragTask key={t.id} t={t} disabled={!canEdit} onOpen={() => setEdit(t)} />)}
              </Column>
            );
          })}
        </div>
        <DragOverlay>{active ? <TaskCard t={active} dragging /> : null}</DragOverlay>
      </DndContext>
      {edit && <TaskSheet projectId={projectId} task={edit} onClose={() => setEdit(null)} canEdit={canEdit} staff={staff} />}
    </>
  );
}

function TaskSheet({ projectId, task, onClose, canEdit, staff }: { projectId: string; task: Partial<TaskRow>; onClose: () => void; canEdit: boolean; staff: ComboOption[] }) {
  const router = useRouter();
  const [v, setV] = React.useState({
    title: task.title ?? "", description: task.description ?? "", status: task.status ?? "offen", is_milestone: task.is_milestone ?? false,
    assignee_id: task.assignee_id ?? null, due_date: task.due_date ?? "", estimate_hours: task.estimate_hours?.toString() ?? "",
  });
  const [err, setErr] = React.useState<string | null>(null);
  const up = (k: keyof typeof v, val: unknown) => setV((s) => ({ ...s, [k]: val }));
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={task.id ? "Aufgabe" : "Neue Aufgabe"}
      footer={canEdit ? (
        <>
          {task.id && <ConfirmDialog title="Aufgabe löschen?" confirmLabel="Löschen" destructive onConfirm={async () => { const r = await deleteTask(projectId, task.id!); if (!r.ok) return toast.error(r.error); onClose(); router.refresh(); }} trigger={<Button variant="ghost" className="mr-auto text-[var(--tone-red-fg)]"><Trash2 /> Löschen</Button>} />}
          <Button variant="ghost" onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" onClick={async () => {
            const r = await saveTask(projectId, task.id ?? null, v as TaskInput);
            if (!r.ok) return setErr(r.error);
            toast.success("Aufgabe gespeichert"); onClose(); router.refresh();
          }}>Speichern</Button>
        </>
      ) : <Button onClick={onClose}>Schliessen</Button>}
    >
      <fieldset disabled={!canEdit} className="space-y-4">
        <Field label="Titel"><Input autoFocus value={v.title} onChange={(e) => up("title", e.target.value)} maxLength={300} /></Field>
        <Field label="Beschreibung"><Textarea rows={4} value={v.description} onChange={(e) => up("description", e.target.value)} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Status"><Select value={v.status} onChange={(e) => up("status", e.target.value)}>{COLS.map((c) => <option key={c} value={c}>{TASK_STATUS[c].label}</option>)}</Select></Field>
          <Field label="Zuständig"><Combo options={staff} value={v.assignee_id} onChange={(x) => up("assignee_id", x)} placeholder="–" disabled={!canEdit} /></Field>
          <Field label="Fällig"><Input type="date" value={v.due_date} onChange={(e) => up("due_date", e.target.value)} /></Field>
          <Field label="Schätzung (Stunden)"><Input inputMode="decimal" value={v.estimate_hours} onChange={(e) => up("estimate_hours", e.target.value)} /></Field>
        </div>
        <Checkbox label="Meilenstein" checked={v.is_milestone} onChange={(e) => up("is_milestone", e.target.checked)} />
        {task.completed_at && <p className="text-xs text-subtle">Erledigt am {fmtDate(task.completed_at)}</p>}
        {err && <p className="rounded-md bg-[var(--tone-red-bg)] px-3 py-2 text-sm text-[var(--tone-red-fg)]">{err}</p>}
      </fieldset>
    </Sheet>
  );
}
