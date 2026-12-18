"use client";
import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, LayoutList, Columns3, Bookmark, X, Trash2, BookmarkPlus } from "lucide-react";
import { toast } from "sonner";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Modal } from "@/components/ui/sheet";
import { deleteFilter, saveFilter } from "@/lib/actions/tickets";
import { PRIORITY, PRIORITY_ORDER, TICKET_SOURCE, TICKET_STATUS, TICKET_STATUS_ORDER } from "@/lib/labels";
import { cn } from "@/lib/utils";

type Opt = { value: string; label: string };
const FILTER_KEYS = ["q", "kunde", "status", "prio", "zustaendig", "kategorie", "quelle", "sla", "wiedervorlage", "archiv"];

export function TicketToolbar({ customers, categories, staff, saved }: { customers: Opt[]; categories: Opt[]; staff: Opt[]; saved: { id: string; name: string; filter: Record<string, string> }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [q, setQ] = React.useState(sp.get("q") ?? "");
  const [saveOpen, setSaveOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const view = sp.get("ansicht") === "kanban" ? "kanban" : "liste";

  const set = React.useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(sp.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === "") next.delete(k);
        else next.set(k, v);
      }
      if (!("seite" in patch)) next.delete("seite");
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [sp, router, pathname],
  );

  React.useEffect(() => {
    const t = setTimeout(() => {
      if ((sp.get("q") ?? "") !== q) set({ q: q || null });
    }, 300);
    return () => clearTimeout(t);
  }, [q, sp, set]);

  const active = FILTER_KEYS.filter((k) => k !== "status" && sp.get(k)).length + (sp.get("status") && sp.get("status") !== "offen" ? 1 : 0);
  const current = Object.fromEntries(FILTER_KEYS.filter((k) => sp.get(k)).map((k) => [k, sp.get(k)!]));

  return (
    <div className="flex flex-col gap-2 border-b border-border p-3 lg:flex-row lg:items-center">
      <div className="relative min-w-0 lg:w-64">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nummer oder Betreff" className="pl-8" aria-label="Tickets durchsuchen" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect label="Kunde" value={sp.get("kunde")} onChange={(v) => set({ kunde: v })} options={customers} allLabel="Alle Kunden" />
        <FilterSelect
          label="Status"
          value={sp.get("status") ?? "offen"}
          onChange={(v) => set({ status: v === "offen" ? null : v })}
          options={[{ value: "offen", label: "Alle offenen" }, { value: "erledigt", label: "Erledigt" }, { value: "alle", label: "Alle Status" }, ...TICKET_STATUS_ORDER.map((s) => ({ value: s, label: TICKET_STATUS[s].label }))]}
        />
        <FilterSelect label="Priorität" value={sp.get("prio")} onChange={(v) => set({ prio: v })} options={[...PRIORITY_ORDER].reverse().map((p) => ({ value: p, label: PRIORITY[p].label }))} allLabel="Alle Prioritäten" />
        <FilterSelect
          label="Zuständig"
          value={sp.get("zustaendig")}
          onChange={(v) => set({ zustaendig: v })}
          options={[{ value: "ich", label: "Mir zugewiesen" }, { value: "keiner", label: "Nicht zugewiesen" }, ...staff]}
          allLabel="Alle Zuständigen"
        />
        <FilterSelect label="Kategorie" value={sp.get("kategorie")} onChange={(v) => set({ kategorie: v })} options={categories} allLabel="Alle Kategorien" className="hidden xl:block" />
        <FilterSelect
          label="Weitere"
          value={sp.get("sla") ? `sla:${sp.get("sla")}` : sp.get("wiedervorlage") ? `wv:${sp.get("wiedervorlage")}` : sp.get("quelle") ? `q:${sp.get("quelle")}` : sp.get("archiv") ? "archiv" : null}
          onChange={(v) => {
            const patch: Record<string, string | null> = { sla: null, wiedervorlage: null, quelle: null, archiv: null };
            if (v?.startsWith("sla:")) patch.sla = v.slice(4);
            if (v?.startsWith("wv:")) patch.wiedervorlage = v.slice(3);
            if (v?.startsWith("q:")) patch.quelle = v.slice(2);
            if (v === "archiv") patch.archiv = "1";
            set(patch);
          }}
          options={[
            { value: "sla:ueberschritten", label: "SLA überschritten" },
            { value: "sla:gefaehrdet", label: "SLA gefährdet (< 4 h)" },
            { value: "wv:faellig", label: "Wiedervorlage fällig" },
            { value: "wv:alle", label: "Mit Wiedervorlage" },
            ...Object.entries(TICKET_SOURCE).map(([k, l]) => ({ value: `q:${k}`, label: `Quelle: ${l}` })),
            { value: "archiv", label: "Archivierte Tickets" },
          ]}
          allLabel="Weitere Filter"
        />
        {active > 0 && (
          <Button variant="ghost" size="sm" onClick={() => router.replace(`${pathname}${view === "kanban" ? "?ansicht=kanban" : ""}`)}>
            <X /> Zurücksetzen
          </Button>
        )}
      </div>
      <div className="flex items-center gap-2 lg:ml-auto">
        <Menu>
          <MenuTrigger asChild>
            <Button size="md" variant="secondary">
              <Bookmark /> Ansichten
            </Button>
          </MenuTrigger>
          <MenuContent className="w-60">
            <MenuLabel>Gespeicherte Filter</MenuLabel>
            {saved.length === 0 && <p className="px-2.5 py-1.5 text-xs text-subtle">Noch keine gespeicherten Filter</p>}
            {saved.map((f) => (
              <MenuItem key={f.id} onSelect={() => router.replace(`${pathname}?${new URLSearchParams({ ...f.filter, ...(view === "kanban" ? { ansicht: "kanban" } : {}) })}`)} className="group">
                <Bookmark /> <span className="truncate">{f.name}</span>
                <span
                  role="button"
                  tabIndex={-1}
                  className="ml-auto rounded p-0.5 opacity-0 hover:bg-surface-3 group-hover:opacity-100"
                  aria-label="Filter löschen"
                  onPointerDown={async (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    await deleteFilter(f.id);
                    router.refresh();
                  }}
                >
                  <Trash2 className="size-3.5" />
                </span>
              </MenuItem>
            ))}
            <MenuSeparator />
            <MenuItem onSelect={() => setSaveOpen(true)} disabled={Object.keys(current).length === 0}>
              <BookmarkPlus /> Aktuellen Filter speichern
            </MenuItem>
          </MenuContent>
        </Menu>
        <div className="flex rounded-md border border-border bg-surface p-0.5" role="group" aria-label="Ansicht">
          {[
            { v: "liste", icon: LayoutList, label: "Liste" },
            { v: "kanban", icon: Columns3, label: "Kanban" },
          ].map((o) => (
            <button
              key={o.v}
              type="button"
              aria-pressed={view === o.v}
              onClick={() => set({ ansicht: o.v === "liste" ? null : o.v })}
              className={cn("flex h-7 items-center gap-1.5 rounded px-2 text-xs font-medium", view === o.v ? "bg-surface-3 text-fg" : "text-subtle hover:text-fg")}
            >
              <o.icon className="size-3.5" /> {o.label}
            </button>
          ))}
        </div>
      </div>
      <Modal
        open={saveOpen}
        onOpenChange={setSaveOpen}
        title="Filter speichern"
        description="Der Filter erscheint unter «Ansichten» nur für Sie."
        footer={
          <>
            <Button variant="ghost" onClick={() => setSaveOpen(false)}>
              Abbrechen
            </Button>
            <Button
              variant="primary"
              disabled={!name.trim()}
              onClick={async () => {
                const r = await saveFilter(name, current);
                if (!r.ok) return toast.error(r.error);
                toast.success("Filter gespeichert");
                setSaveOpen(false);
                setName("");
                router.refresh();
              }}
            >
              Speichern
            </Button>
          </>
        }
      >
        <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Kritische Tickets Alpenblick" maxLength={60} />
      </Modal>
    </div>
  );
}

function FilterSelect({ label, value, onChange, options, allLabel, className }: { label: string; value: string | null; onChange: (v: string | null) => void; options: Opt[]; allLabel?: string; className?: string }) {
  return (
    <Select
      aria-label={label}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
      className={cn("h-8 w-[calc(50%-0.25rem)] sm:w-[156px] pr-8 text-sm", value && value !== "offen" && "border-brand/40 bg-brand-soft/40 text-fg", className)}
    >
      {allLabel && <option value="">{allLabel}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}
