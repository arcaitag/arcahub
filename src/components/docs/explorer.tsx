"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { DndContext, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, DragOverlay } from "@dnd-kit/core";
import { ChevronRight, Folder, FolderOpen, FolderPlus, FilePlus2, FileText, BookOpen, MoreHorizontal, Pencil, Archive, Search, Link2, Home, GripVertical, Share2, Lock, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Field } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/sheet";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { EmptyState } from "@/components/ui/misc";
import { archiveFolder, createDocument, createFolder, linkKbToFolder, lookupDocTemplates, lookupLinkTargets, moveDocument, moveFolder, renameFolder } from "@/lib/actions/docs";
import { DOC_STATUS } from "@/lib/labels";
import { fmtRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DocListItem, Folder as F } from "@/lib/data/docs";

type Props = { space: "customer" | "kb"; customerId: string | null; folders: F[]; docs: DocListItem[]; canEdit: boolean; docBase: string };

function DropFolder({ id, children, className }: { id: string; children: React.ReactNode; className?: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: `f:${id}` });
  return <div ref={setNodeRef} className={cn(className, isOver && "rounded-md bg-brand-soft ring-1 ring-brand/30")}>{children}</div>;
}

function Drag({ id, children, disabled }: { id: string; children: React.ReactNode; disabled: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id, disabled });
  return (
    <div ref={setNodeRef} className={cn("flex items-center", isDragging && "opacity-40")}>
      {!disabled && (
        <span {...attributes} {...listeners} className="-ml-1 mr-0.5 cursor-grab touch-none rounded p-0.5 text-subtle opacity-0 hover:text-fg group-hover:opacity-100" aria-label="Ziehen zum Verschieben">
          <GripVertical className="size-3.5" />
        </span>
      )}
      {children}
    </div>
  );
}

export function DocExplorer({ space, customerId, folders, docs, canEdit, docBase }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const current = sp.get("ordner");
  const [q, setQ] = React.useState("");
  const [open, setOpen] = React.useState<Set<string>>(() => {
    const s = new Set<string>();
    const byId = new Map(folders.map((f) => [f.id, f]));
    let cur = current ? byId.get(current) : undefined;
    while (cur) {
      s.add(cur.id);
      cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
    }
    return s;
  });
  const [dialog, setDialog] = React.useState<null | { kind: "folder" | "rename" | "doc" | "kb"; folderId: string | null; name?: string }>(null);
  const [dragLabel, setDragLabel] = React.useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const children = React.useMemo(() => {
    const m = new Map<string | null, F[]>();
    for (const f of folders) m.set(f.parent_id, [...(m.get(f.parent_id) ?? []), f]);
    return m;
  }, [folders]);
  const countIn = React.useMemo(() => {
    const m = new Map<string | null, number>();
    for (const d of docs) m.set(d.folder_id, (m.get(d.folder_id) ?? 0) + 1);
    return m;
  }, [docs]);
  const byId = React.useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);
  const path: F[] = [];
  {
    let cur = current ? byId.get(current) : undefined;
    while (cur) {
      path.unshift(cur);
      cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
    }
  }

  const go = (id: string | null) => {
    const n = new URLSearchParams(sp.toString());
    if (id) n.set("ordner", id);
    else n.delete("ordner");
    router.replace(`${pathname}${n.size ? `?${n}` : ""}`, { scroll: false });
  };

  const run = async (p: Promise<{ ok: boolean; error?: string; id?: string }>, ok?: string) => {
    const r = await p;
    if (!r.ok) {
      toast.error((r as { error: string }).error);
      return null;
    }
    if (ok) toast.success(ok);
    router.refresh();
    return r;
  };

  const onDragEnd = async (e: DragEndEvent) => {
    setDragLabel(null);
    const over = e.over?.id as string | undefined;
    if (!over) return;
    const target = over === "f:__root" ? null : over.slice(2);
    const id = String(e.active.id);
    if (id.startsWith("d:")) {
      const doc = docs.find((d) => d.id === id.slice(2));
      if (!doc || doc.linked || doc.folder_id === target) return;
      await run(moveDocument(doc.id, target), "Dokument verschoben");
    } else if (id.startsWith("f:")) {
      const fid = id.slice(2);
      if (fid === target || byId.get(fid)?.parent_id === target) return;
      await run(moveFolder(fid, target), "Ordner verschoben");
    }
  };

  const term = q.trim().toLowerCase();
  const visibleDocs = term ? docs.filter((d) => `${d.title} ${d.tags.join(" ")}`.toLowerCase().includes(term)) : docs.filter((d) => d.folder_id === current);
  const subfolders = term ? [] : children.get(current) ?? [];

  const Tree = ({ parent, depth }: { parent: string | null; depth: number }) => (
    <ul>
      {(children.get(parent) ?? []).map((f) => {
        const isOpen = open.has(f.id);
        const has = (children.get(f.id) ?? []).length > 0;
        return (
          <li key={f.id}>
            <DropFolder id={f.id}>
              <div className={cn("group flex h-8 items-center rounded-md pr-1 text-sm", current === f.id ? "bg-brand-soft text-brand-soft-fg" : "hover:bg-surface-3")} style={{ paddingLeft: 4 + depth * 14 }}>
                <button type="button" aria-label={isOpen ? "Zuklappen" : "Aufklappen"} onClick={() => setOpen((s) => { const n = new Set(s); if (n.has(f.id)) n.delete(f.id); else n.add(f.id); return n; })} className={cn("flex size-5 items-center justify-center rounded text-subtle", !has && "invisible")}>
                  <ChevronRight className={cn("size-3.5 transition-transform", isOpen && "rotate-90")} />
                </button>
                <Drag id={`f:${f.id}`} disabled={!canEdit}>
                  <button type="button" onClick={() => { go(f.id); setOpen((s) => new Set(s).add(f.id)); }} className="flex min-w-0 items-center gap-1.5 text-left">
                    {current === f.id ? <FolderOpen className="size-4 shrink-0 text-brand" /> : <Folder className="size-4 shrink-0 text-subtle" />}
                    <span className="truncate">{f.name}</span>
                    {f.restricted_role_ids.length > 0 && <Lock className="size-3 shrink-0 text-subtle" aria-label="Eingeschränkt" />}
                  </button>
                </Drag>
                <span className="ml-auto pl-2 text-2xs tabular text-subtle">{countIn.get(f.id) || ""}</span>
              </div>
            </DropFolder>
            {isOpen && has && <Tree parent={f.id} depth={depth + 1} />}
          </li>
        );
      })}
    </ul>
  );

  return (
    <DndContext id="doc-explorer" sensors={sensors} onDragStart={(e) => setDragLabel(String(e.active.id).startsWith("d:") ? docs.find((d) => `d:${d.id}` === e.active.id)?.title ?? "" : byId.get(String(e.active.id).slice(2))?.name ?? "")} onDragEnd={onDragEnd} onDragCancel={() => setDragLabel(null)}>
      <div className="grid min-h-[560px] overflow-hidden rounded-lg border border-border bg-surface lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="border-b border-border bg-surface-2 p-2 lg:border-b-0 lg:border-r">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-xs font-semibold uppercase tracking-[0.05em] text-subtle">Ordner</span>
            {canEdit && <Button variant="ghost" size="icon-sm" aria-label="Ordner auf oberster Ebene" onClick={() => setDialog({ kind: "folder", folderId: null })}><FolderPlus /></Button>}
          </div>
          <DropFolder id="__root">
            <button type="button" onClick={() => go(null)} className={cn("flex h-8 w-full items-center gap-1.5 rounded-md px-2 text-sm", !current ? "bg-brand-soft text-brand-soft-fg" : "hover:bg-surface-3")}>
              <Home className="size-4 text-subtle" /> Alle Ordner
              <span className="ml-auto text-2xs tabular text-subtle">{docs.length}</span>
            </button>
          </DropFolder>
          <div className="mt-1 max-h-[70vh] overflow-y-auto"><Tree parent={null} depth={0} /></div>
        </div>

        <div className="min-w-0">
          <div className="flex flex-col gap-2 border-b border-border p-3 md:flex-row md:items-center">
            <nav aria-label="Ordnerpfad" className="flex min-w-0 flex-wrap items-center gap-1 text-sm">
              <button type="button" onClick={() => go(null)} className="text-muted hover:text-fg">Übersicht</button>
              {path.map((f) => (
                <span key={f.id} className="flex items-center gap-1">
                  <ChevronRight className="size-3.5 text-subtle" />
                  <button type="button" onClick={() => go(f.id)} className={cn(f.id === current ? "font-medium text-fg" : "text-muted hover:text-fg")}>{f.name}</button>
                </span>
              ))}
            </nav>
            <div className="flex items-center gap-2 md:ml-auto">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-subtle" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="In diesem Bereich suchen" className="h-8 w-56 pl-7" aria-label="Dokumente filtern" />
                {q && <button type="button" onClick={() => setQ("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-subtle" aria-label="Suche löschen"><X className="size-3.5" /></button>}
              </div>
              {canEdit && (
                <Menu>
                  <MenuTrigger asChild>
                    <Button variant="primary"><FilePlus2 /> Neu</Button>
                  </MenuTrigger>
                  <MenuContent className="w-60">
                    <MenuItem onSelect={() => setDialog({ kind: "doc", folderId: current })}><FileText /> Dokument</MenuItem>
                    <MenuItem onSelect={() => setDialog({ kind: "folder", folderId: current })}><FolderPlus /> Ordner{current ? " hier" : ""}</MenuItem>
                    {space === "customer" && current && (
                      <>
                        <MenuSeparator />
                        <MenuItem onSelect={() => setDialog({ kind: "kb", folderId: current })}><Link2 /> Wissensartikel einbinden</MenuItem>
                      </>
                    )}
                  </MenuContent>
                </Menu>
              )}
              {canEdit && current && (
                <Menu>
                  <MenuTrigger asChild><Button size="icon" aria-label="Ordneraktionen"><MoreHorizontal /></Button></MenuTrigger>
                  <MenuContent>
                    <MenuItem onSelect={() => setDialog({ kind: "rename", folderId: current, name: byId.get(current)?.name })}><Pencil /> Umbenennen</MenuItem>
                    <MenuItem destructive onSelect={async () => { const parent = byId.get(current)?.parent_id ?? null; if (await run(archiveFolder(current, true), "Ordner archiviert")) go(parent); }}><Archive /> Archivieren</MenuItem>
                  </MenuContent>
                </Menu>
              )}
            </div>
          </div>

          {subfolders.length === 0 && visibleDocs.length === 0 ? (
            <EmptyState icon={<FolderOpen />} title={term ? "Keine Treffer" : "Dieser Ordner ist leer"} description={canEdit && !term ? "Erstellen Sie ein Dokument oder ziehen Sie bestehende Dokumente hierher." : undefined} />
          ) : (
            <ul className="divide-y divide-border">
              {subfolders.map((f) => (
                <li key={f.id}>
                  <DropFolder id={f.id}>
                    <button type="button" onClick={() => { go(f.id); setOpen((s) => new Set(s).add(f.id)); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-surface-2">
                      <Folder className="size-4 text-subtle" />
                      <span className="font-medium">{f.name}</span>
                      <span className="ml-auto text-xs text-subtle">{(countIn.get(f.id) ?? 0) + (children.get(f.id)?.length ?? 0)} Einträge</span>
                    </button>
                  </DropFolder>
                </li>
              ))}
              {visibleDocs.map((d) => (
                <li key={`${d.id}:${d.folder_id}`} className="group flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
                  <Drag id={`d:${d.id}`} disabled={!canEdit || !!d.linked}>
                    {d.linked ? <BookOpen className="size-4 shrink-0 text-subtle" /> : <FileText className="size-4 shrink-0 text-subtle" />}
                  </Drag>
                  <Link href={d.linked ? `/wissen/${d.id}` : `${docBase}/${d.id}`} className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium group-hover:text-brand">{d.title}</p>
                    <p className="truncate text-xs text-subtle">
                      {term && d.folder_id ? `${byId.get(d.folder_id)?.name ?? ""} · ` : ""}
                      {d.linked ? "Wissensartikel (eingebunden)" : `${fmtRelative(d.updated_at)}${d.updated_by_name ? ` · ${d.updated_by_name}` : ""}`}
                      {d.tags.length > 0 && ` · ${d.tags.slice(0, 4).join(", ")}`}
                    </p>
                  </Link>
                  {d.shared_with_customer && <Share2 className="size-3.5 text-[var(--tone-green-fg)]" aria-label="Im Kundenportal freigegeben" />}
                  {d.status !== "aktuell" && <Badge tone={DOC_STATUS[d.status]?.tone ?? "gray"}>{DOC_STATUS[d.status]?.label}</Badge>}
                  {d.linked && canEdit && d.folder_id && (
                    <button type="button" className="text-subtle opacity-0 hover:text-fg group-hover:opacity-100" aria-label="Einbindung entfernen" onClick={() => run(linkKbToFolder(d.folder_id!, d.id, false), "Einbindung entfernt")}>
                      <X className="size-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <DragOverlay>{dragLabel ? <div className="rounded-md border border-border bg-surface px-3 py-1.5 text-sm shadow-pop">{dragLabel}</div> : null}</DragOverlay>
      <ExplorerDialog dialog={dialog} onClose={() => setDialog(null)} space={space} customerId={customerId} docBase={docBase} run={run} />
    </DndContext>
  );
}

function ExplorerDialog({ dialog, onClose, space, customerId, docBase, run }: { dialog: null | { kind: "folder" | "rename" | "doc" | "kb"; folderId: string | null; name?: string }; onClose: () => void; space: "customer" | "kb"; customerId: string | null; docBase: string; run: (p: Promise<{ ok: boolean; error?: string; id?: string }>, ok?: string) => Promise<unknown> }) {
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [tpl, setTpl] = React.useState<string | null>(null);
  const [opts, setOpts] = React.useState<ComboOption[]>([]);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    setName(dialog?.name ?? "");
    setTpl(null);
    if (dialog?.kind === "doc") lookupDocTemplates().then(setOpts);
    if (dialog?.kind === "kb") lookupLinkTargets("document", null).then(setOpts);
  }, [dialog]);
  if (!dialog) return null;
  const titles = { folder: "Neuer Ordner", rename: "Ordner umbenennen", doc: "Neues Dokument", kb: "Wissensartikel einbinden" };
  const submit = async () => {
    setBusy(true);
    try {
      if (dialog.kind === "folder") await run(createFolder({ space, customer_id: customerId, parent_id: dialog.folderId, name }), "Ordner erstellt");
      if (dialog.kind === "rename") await run(renameFolder(dialog.folderId!, name), "Umbenannt");
      if (dialog.kind === "kb" && tpl) await run(linkKbToFolder(dialog.folderId!, tpl, true), "Wissensartikel eingebunden");
      if (dialog.kind === "doc") {
        const r = (await run(createDocument({ space, customer_id: customerId, folder_id: dialog.folderId, title: name, template_id: tpl }))) as { id?: string } | null;
        if (r?.id) router.push(`${docBase}/${r.id}`);
      }
      onClose();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={titles[dialog.kind]}
      description={dialog.kind === "kb" ? "Der Artikel bleibt in der Wissensdatenbank und erscheint zusätzlich in diesem Ordner. Es entsteht keine Kopie." : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" disabled={busy || (dialog.kind === "kb" ? !tpl : !name.trim())} onClick={submit}>{dialog.kind === "kb" ? "Einbinden" : dialog.kind === "rename" ? "Speichern" : "Erstellen"}</Button>
        </>
      }
    >
      <div className="space-y-3">
        {dialog.kind !== "kb" && (
          <Field label={dialog.kind === "doc" ? "Titel" : "Name"}>
            <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && name.trim() && submit()} maxLength={dialog.kind === "doc" ? 300 : 200} />
          </Field>
        )}
        {dialog.kind === "doc" && (
          <Field label="Vorlage">
            <Combo options={opts} value={tpl} onChange={setTpl} placeholder="Leeres Dokument" />
          </Field>
        )}
        {dialog.kind === "kb" && (
          <Field label="Wissensartikel">
            <Combo options={opts} value={tpl} onChange={setTpl} placeholder="Artikel suchen" />
          </Field>
        )}
      </div>
    </Modal>
  );
}
