"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Star, Printer, History, Archive, ArchiveRestore, Share2, Check, Loader2, AlertCircle, Plus, X, Ticket, Monitor, FolderKanban, FileText, CheckCircle2, MoreHorizontal, FolderInput, RotateCcw } from "lucide-react";
import { DocEditor } from "@/components/docs/editor";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { Sheet, Modal } from "@/components/ui/sheet";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { ConfirmDialog } from "@/components/ui/confirm";
import { archiveDocument, getVersion, linkTarget, lookupLinkTargets, markReviewed, moveDocument, restoreVersion, saveDocument, shareDocument, toggleFavorite, uploadDocumentFile } from "@/lib/actions/docs";
import { DOC_STATUS } from "@/lib/labels";
import { fmtDate, fmtDateTime, fmtRelative } from "@/lib/format";
import type { TNode } from "@/lib/tiptap-schema";
import { cn } from "@/lib/utils";

type LinkItem = { id: string; label: string; hint?: string; href: string };
type Props = {
  doc: { id: string; space: "customer" | "kb"; customer_id: string | null; folder_id: string | null; title: string; content: TNode; tags: string[]; status: string; shared_with_customer: boolean; review_interval_days: number | null; reviewed_at: string | null; version: number; created_at: string; updated_at: string; archived_at: string | null; creator: string | null; editor: string | null };
  links: Record<"ticket" | "asset" | "project" | "document", LinkItem[]>;
  backlinks: { id: string; title: string; space: string }[];
  versions: { id: string; version: number; title: string; created_at: string; author: string | null }[];
  favorite: boolean;
  folders: { id: string; name: string; parent_id: string | null }[];
  canEdit: boolean;
  canShare: boolean;
};

const LINK_KINDS = [
  { k: "ticket" as const, label: "Tickets", icon: Ticket },
  { k: "asset" as const, label: "Geräte", icon: Monitor },
  { k: "project" as const, label: "Projekte", icon: FolderKanban },
  { k: "document" as const, label: "Dokumente", icon: FileText },
];

export function DocumentView(p: Props) {
  const router = useRouter();
  const d = p.doc;
  const [title, setTitle] = React.useState(d.title);
  const [save, setSave] = React.useState<{ s: "idle" | "saving" | "saved" | "error"; msg?: string; at?: string }>({ s: "idle", at: d.updated_at });
  const pending = React.useRef<TNode | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const [tags, setTags] = React.useState<string[]>(d.tags);
  const [tagInput, setTagInput] = React.useState("");
  const [fav, setFav] = React.useState(p.favorite);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [preview, setPreview] = React.useState<{ id: string; version: number; title: string; content: TNode; created_at: string } | null>(null);
  const [moveOpen, setMoveOpen] = React.useState(false);
  const [editorKey, setEditorKey] = React.useState(0);

  const flush = React.useCallback(async () => {
    if (!pending.current) return;
    const content = pending.current;
    pending.current = null;
    setSave({ s: "saving" });
    const r = await saveDocument(d.id, { content });
    if (!r.ok) {
      setSave({ s: "error", msg: r.error });
      pending.current = content;
      return;
    }
    setSave({ s: "saved", at: r.data!.updated_at });
  }, [d.id]);

  const onChange = (json: TNode) => {
    pending.current = json;
    setSave((x) => (x.s === "error" ? x : { s: "idle", at: x.at }));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 1200);
  };

  React.useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.current) {
        flush();
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      if (pending.current) flush();
    };
  }, [flush]);

  const savePatch = async (patch: Parameters<typeof saveDocument>[1], ok?: string) => {
    const r = await saveDocument(d.id, patch);
    if (!r.ok) return toast.error(r.error);
    if (ok) toast.success(ok);
    router.refresh();
  };

  const addTag = (t: string) => {
    const v = t.trim().toLowerCase();
    if (!v || tags.includes(v)) return;
    const next = [...tags, v];
    setTags(next);
    setTagInput("");
    savePatch({ tags: next });
  };

  const reviewDue = d.review_interval_days && new Date(d.reviewed_at ?? d.updated_at).getTime() + d.review_interval_days * 864e5 < Date.now();

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0">
        {d.archived_at && <div className="mb-3 rounded-md bg-surface-3 px-3 py-2 text-sm text-muted">Dieses Dokument ist archiviert.</div>}
        {reviewDue && (
          <div className="mb-3 flex items-center gap-3 rounded-md bg-[var(--tone-amber-bg)] px-3 py-2 text-sm text-[var(--tone-amber-fg)]">
            <AlertCircle className="size-4" /> Überprüfung fällig (Intervall {d.review_interval_days} Tage).
            {p.canEdit && (
              <Button size="sm" className="ml-auto" onClick={async () => { const r = await markReviewed(d.id); if (!r.ok) toast.error(r.error); else { toast.success("Als überprüft markiert"); router.refresh(); } }}>
                <CheckCircle2 /> Als überprüft markieren
              </Button>
            )}
          </div>
        )}
        <div className="rounded-lg border border-border bg-surface shadow-xs">
          <div className="flex items-start gap-3 border-b border-border px-6 pb-4 pt-5 sm:px-10">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => title.trim() && title !== d.title && savePatch({ title: title.trim() })}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              readOnly={!p.canEdit}
              aria-label="Titel"
              className="min-w-0 flex-1 bg-transparent text-[22px] font-semibold tracking-[-0.01em] outline-none"
            />
            <div className="flex shrink-0 items-center gap-1 pt-1.5">
              <span className="mr-2 flex items-center gap-1.5 text-xs text-subtle" aria-live="polite">
                {save.s === "saving" && (<><Loader2 className="size-3 animate-spin" /> Speichert …</>)}
                {save.s === "saved" && (<><Check className="size-3 text-[var(--tone-green-dot)]" /> Gespeichert</>)}
                {save.s === "idle" && save.at && `Version ${d.version} · ${fmtRelative(save.at)}`}
                {save.s === "error" && <span className="text-[var(--tone-red-fg)]">Nicht gespeichert</span>}
              </span>
              <Button variant="ghost" size="icon-sm" aria-label={fav ? "Aus Favoriten entfernen" : "Zu Favoriten"} onClick={async () => { setFav(!fav); await toggleFavorite(d.id, !fav); }}>
                <Star className={cn(fav && "fill-[var(--tone-amber-dot)] text-[var(--tone-amber-dot)]")} />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label="Drucken / PDF" asChild>
                <a href={`/druck/dokument/${d.id}`} target="_blank" rel="noopener"><Printer /></a>
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label="Versionen" onClick={() => setHistoryOpen(true)}>
                <History />
              </Button>
              {p.canEdit && (
                <Menu>
                  <MenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label="Weitere Aktionen"><MoreHorizontal /></Button>
                  </MenuTrigger>
                  <MenuContent>
                    <MenuItem onSelect={() => setMoveOpen(true)}><FolderInput /> Verschieben …</MenuItem>
                    <MenuSeparator />
                    <MenuItem onSelect={async () => { const r = await archiveDocument(d.id, !d.archived_at); if (!r.ok) toast.error(r.error); else { toast.success(d.archived_at ? "Wiederhergestellt" : "Archiviert"); router.refresh(); } }}>
                      {d.archived_at ? <ArchiveRestore /> : <Archive />} {d.archived_at ? "Wiederherstellen" : "Archivieren"}
                    </MenuItem>
                  </MenuContent>
                </Menu>
              )}
            </div>
          </div>
          {save.s === "error" && <p className="border-b border-border bg-[var(--tone-red-bg)] px-6 py-2 text-sm text-[var(--tone-red-fg)] sm:px-10">{save.msg}</p>}
          <DocEditor
            key={editorKey}
            content={d.content}
            editable={p.canEdit && !d.archived_at}
            onChange={onChange}
            upload={async (f) => {
              const fd = new FormData();
              fd.append("file", f);
              const r = await uploadDocumentFile(d.id, fd);
              if (!r.ok) {
                toast.error(r.error);
                return null;
              }
              return r.data!;
            }}
          />
        </div>
      </div>

      <aside className="space-y-4">
        <div className="rounded-lg border border-border bg-surface p-4 text-sm">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-subtle">Status</span>
              <Select disabled={!p.canEdit} className="h-7 w-40 text-sm" value={d.status} onChange={(e) => savePatch({ status: e.target.value as never }, "Status geändert")}>
                {Object.entries(DOC_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </Select>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-subtle">Überprüfung</span>
              <Select disabled={!p.canEdit} className="h-7 w-40 text-sm" value={String(d.review_interval_days ?? "")} onChange={(e) => savePatch({ review_interval_days: e.target.value ? Number(e.target.value) : null }, "Gespeichert")}>
                <option value="">Kein Intervall</option>
                <option value="90">Alle 3 Monate</option>
                <option value="180">Alle 6 Monate</option>
                <option value="365">Jährlich</option>
              </Select>
            </div>
            {d.space === "customer" && p.canShare && (
              <label className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs text-subtle"><Share2 className="size-3.5" /> Im Kundenportal freigeben</span>
                <Switch checked={d.shared_with_customer} onCheckedChange={async (v) => { const r = await shareDocument(d.id, v); if (!r.ok) toast.error(r.error); else { toast.success(v ? "Für den Kunden freigegeben" : "Freigabe entfernt"); router.refresh(); } }} />
              </label>
            )}
          </div>
          <div className="mt-4 border-t border-border pt-3">
            <p className="mb-2 text-xs text-subtle">Schlagwörter</p>
            <div className="flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <span key={t} className="inline-flex items-center gap-1 rounded bg-surface-3 px-1.5 py-0.5 text-xs">
                  {t}
                  {p.canEdit && <button type="button" aria-label={`${t} entfernen`} onClick={() => { const next = tags.filter((x) => x !== t); setTags(next); savePatch({ tags: next }); }}><X className="size-3" /></button>}
                </span>
              ))}
              {p.canEdit && (
                <Input value={tagInput} onChange={(e) => setTagInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(tagInput); } }} onBlur={() => tagInput && addTag(tagInput)} placeholder="+ Schlagwort" className="h-6 w-28 px-1.5 text-xs" />
              )}
            </div>
          </div>
          <dl className="mt-4 space-y-1 border-t border-border pt-3 text-xs">
            <div className="flex justify-between gap-2"><dt className="text-subtle">Erstellt</dt><dd>{fmtDate(d.created_at)}{d.creator ? ` · ${d.creator}` : ""}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-subtle">Geändert</dt><dd>{fmtDateTime(d.updated_at)}{d.editor ? ` · ${d.editor}` : ""}</dd></div>
            {d.reviewed_at && <div className="flex justify-between gap-2"><dt className="text-subtle">Überprüft</dt><dd>{fmtDate(d.reviewed_at)}</dd></div>}
          </dl>
        </div>

        <div className="rounded-lg border border-border bg-surface">
          {LINK_KINDS.map((k) => (
            <LinkSection key={k.k} kind={k.k} label={k.label} icon={k.icon} items={p.links[k.k]} docId={d.id} customerId={d.customer_id} canEdit={p.canEdit} />
          ))}
          {p.backlinks.length > 0 && (
            <div className="border-t border-border px-4 py-3">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.05em] text-subtle">Verweise auf dieses Dokument</p>
              <ul className="space-y-1 text-sm">
                {p.backlinks.map((b) => <li key={b.id}><Link className="hover:text-brand" href={b.space === "kb" ? `/wissen/${b.id}` : `/dokumentation/${b.id}`}>{b.title}</Link></li>)}
              </ul>
            </div>
          )}
        </div>
      </aside>

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen} title="Versionen" description={`Aktuell Version ${d.version}. Ältere Stände lassen sich ansehen und wiederherstellen.`}>
        {p.versions.length === 0 ? (
          <p className="text-sm text-subtle">Noch keine früheren Versionen.</p>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border">
            {p.versions.map((v) => (
              <li key={v.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                <Badge tone="gray">v{v.version}</Badge>
                <div className="min-w-0 flex-1">
                  <p className="truncate">{v.title}</p>
                  <p className="text-xs text-subtle">{fmtDateTime(v.created_at)}{v.author ? ` · ${v.author}` : ""}</p>
                </div>
                <Button size="sm" variant="ghost" onClick={async () => { const x = await getVersion(d.id, v.id); if (x) setPreview(x as never); }}>Ansehen</Button>
              </li>
            ))}
          </ul>
        )}
      </Sheet>

      <Sheet
        open={!!preview}
        onOpenChange={(o) => !o && setPreview(null)}
        width="xl"
        title={preview ? `Version ${preview.version}: ${preview.title}` : ""}
        description={preview ? `Stand vom ${fmtDateTime(preview.created_at)}` : ""}
        footer={
          p.canEdit && preview ? (
            <ConfirmDialog
              title={`Version ${preview.version} wiederherstellen?`}
              description="Der aktuelle Stand wird als neue Version gesichert und bleibt im Verlauf erhalten."
              confirmLabel="Wiederherstellen"
              onConfirm={async () => {
                const r = await restoreVersion(d.id, preview.id);
                if (!r.ok) return toast.error(r.error);
                toast.success("Version wiederhergestellt");
                setPreview(null);
                setHistoryOpen(false);
                router.refresh();
                setEditorKey((k) => k + 1);
              }}
              trigger={<Button variant="primary"><RotateCcw /> Diese Version wiederherstellen</Button>}
            />
          ) : undefined
        }
      >
        {preview && <DocEditor key={preview.id} content={preview.content} editable={false} />}
      </Sheet>

      <Modal open={moveOpen} onOpenChange={setMoveOpen} title="Dokument verschieben" footer={<Button variant="ghost" onClick={() => setMoveOpen(false)}>Schliessen</Button>}>
        <Combo
          options={[{ value: "__root", label: "Oberste Ebene" }, ...p.folders.map((f) => ({ value: f.id, label: folderLabel(p.folders, f.id) }))]}
          value={d.folder_id ?? "__root"}
          clearable={false}
          onChange={async (v) => {
            const r = await moveDocument(d.id, v === "__root" ? null : v);
            if (!r.ok) return toast.error(r.error);
            toast.success("Verschoben");
            setMoveOpen(false);
            router.refresh();
          }}
        />
      </Modal>
    </div>
  );
}

function folderLabel(folders: { id: string; name: string; parent_id: string | null }[], id: string) {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const parts: string[] = [];
  let cur = byId.get(id);
  let g = 0;
  while (cur && g++ < 20) {
    parts.unshift(cur.name);
    cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
  }
  return parts.join(" / ");
}

function LinkSection({ kind, label, icon: Icon, items, docId, customerId, canEdit }: { kind: "ticket" | "asset" | "project" | "document"; label: string; icon: React.ComponentType<{ className?: string }>; items: LinkItem[]; docId: string; customerId: string | null; canEdit: boolean }) {
  const router = useRouter();
  const [adding, setAdding] = React.useState(false);
  const [opts, setOpts] = React.useState<ComboOption[] | null>(null);
  React.useEffect(() => {
    if (adding && !opts) lookupLinkTargets(kind, customerId).then((o) => setOpts(o.filter((x) => x.value !== docId)));
  }, [adding, opts, kind, customerId, docId]);
  const run = async (id: string, on: boolean) => {
    const r = await linkTarget(docId, kind, id, on);
    if (!r.ok) toast.error(r.error);
    else router.refresh();
  };
  return (
    <div className="border-b border-border px-4 py-3 last:border-0">
      <div className="mb-1.5 flex items-center gap-2">
        <Icon className="size-3.5 text-subtle" />
        <span className="text-xs font-semibold uppercase tracking-[0.05em] text-subtle">{label}</span>
        {canEdit && <button type="button" onClick={() => setAdding((a) => !a)} className="ml-auto rounded p-0.5 text-subtle hover:bg-surface-3 hover:text-fg" aria-label={`${label} verknüpfen`}><Plus className="size-3.5" /></button>}
      </div>
      {adding && <Combo options={(opts ?? []).filter((o) => !items.some((i) => i.id === o.value))} value={null} placeholder={opts ? "Suchen …" : "Lädt …"} onChange={(v) => v && run(v, true).then(() => setAdding(false))} />}
      {items.length === 0 && !adding && <p className="text-xs text-subtle">Keine</p>}
      <ul className="space-y-1">
        {items.map((i) => (
          <li key={i.id} className="group flex items-center gap-2 text-sm">
            <Link href={i.href} className="min-w-0 flex-1 truncate hover:text-brand">{i.label}</Link>
            {i.hint && <span className="text-xs text-subtle">{i.hint}</span>}
            {canEdit && <button type="button" className="text-subtle opacity-0 group-hover:opacity-100" aria-label="Entfernen" onClick={() => run(i.id, false)}><X className="size-3.5" /></button>}
          </li>
        ))}
      </ul>
    </div>
  );
}
