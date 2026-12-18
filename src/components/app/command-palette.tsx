"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { Dialog as D } from "radix-ui";
import { Building2, FileText, BookOpen, Monitor, Ticket, FolderKanban, User, Search, Loader2, CornerDownLeft, FileSignature } from "lucide-react";
import { globalSearch, type SearchHit } from "@/lib/actions/shell";
import { NavIcon } from "@/components/app/icon";
import type { NavSection } from "@/lib/nav";
import { Kbd } from "@/components/ui/misc";

const GROUPS: Record<string, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  ticket: { label: "Tickets", icon: Ticket },
  kunde: { label: "Kunden", icon: Building2 },
  kontakt: { label: "Ansprechpartner", icon: User },
  dokument: { label: "Dokumentation", icon: FileText },
  wissen: { label: "Wissensdatenbank", icon: BookOpen },
  geraet: { label: "Inventar und IP-Adressen", icon: Monitor },
  projekt: { label: "Projekte", icon: FolderKanban },
  vertrag: { label: "Verträge", icon: FileSignature },
};

export function CommandPalette({ open, onOpenChange, nav }: { open: boolean; onOpenChange: (o: boolean) => void; nav: NavSection[] }) {
  const router = useRouter();
  const [q, setQ] = React.useState("");
  const [hits, setHits] = React.useState<SearchHit[]>([]);
  const [loading, setLoading] = React.useState(false);
  const seq = React.useRef(0);

  React.useEffect(() => {
    if (!open) {
      setQ("");
      setHits([]);
    }
  }, [open]);

  React.useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setHits([]);
      setLoading(false);
      return;
    }
    const id = ++seq.current;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const r = await globalSearch(term);
        if (id === seq.current) setHits(r);
      } finally {
        if (id === seq.current) setLoading(false);
      }
    }, 180);
    return () => clearTimeout(t);
  }, [q]);

  const go = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  const grouped = React.useMemo(() => {
    const m = new Map<string, SearchHit[]>();
    for (const h of hits) m.set(h.kind, [...(m.get(h.kind) ?? []), h]);
    return [...m.entries()];
  }, [hits]);

  const navItems = nav.flatMap((s) => s.items);

  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-overlay" />
        <D.Content className="fixed left-1/2 top-[12vh] z-50 w-[calc(100%-1.5rem)] max-w-[640px] -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-surface shadow-pop outline-none">
          <D.Title className="sr-only">Suche</D.Title>
          <D.Description className="sr-only">Tickets, Kunden, Dokumente, Geräte und mehr durchsuchen</D.Description>
          <Command shouldFilter={false} loop>
            <div className="flex items-center gap-2.5 border-b border-border px-4">
              {loading ? <Loader2 className="size-4 animate-spin text-subtle" /> : <Search className="size-4 text-subtle" />}
              <Command.Input
                value={q}
                onValueChange={setQ}
                autoFocus
                placeholder="Tickets, Kunden, Dokumente, Geräte, IP-Adressen suchen …"
                className="h-12 w-full bg-transparent text-[15px] outline-none placeholder:text-subtle"
              />
              <Kbd>Esc</Kbd>
            </div>
            <Command.List className="max-h-[min(60vh,460px)] overflow-y-auto p-1.5">
              {q.trim().length < 2 ? (
                <Command.Group heading="Gehe zu" className="cmdk-group">
                  {navItems.map((n) => (
                    <Command.Item key={n.href} value={n.href} onSelect={() => go(n.href)} className="cmdk-item">
                      <NavIcon name={n.icon} className="size-4 text-subtle" />
                      {n.label}
                    </Command.Item>
                  ))}
                </Command.Group>
              ) : (
                <>
                  {!loading && hits.length === 0 && <div className="px-3 py-10 text-center text-sm text-subtle">Keine Treffer für «{q.trim()}»</div>}
                  {grouped.map(([kind, items]) => {
                    const g = GROUPS[kind] ?? { label: kind, icon: Search };
                    const Icon = g.icon;
                    return (
                      <Command.Group key={kind} heading={g.label} className="cmdk-group">
                        {items.map((h) => (
                          <Command.Item key={kind + h.id} value={kind + h.id} onSelect={() => go(h.href)} className="cmdk-item">
                            <Icon className="size-4 shrink-0 text-subtle" />
                            <span className="min-w-0 flex-1 truncate">{h.title}</span>
                            {h.subtitle && <span className="max-w-[45%] shrink-0 truncate text-xs text-subtle">{h.subtitle}</span>}
                          </Command.Item>
                        ))}
                      </Command.Group>
                    );
                  })}
                </>
              )}
            </Command.List>
            <div className="flex items-center gap-4 border-t border-border bg-surface-2 px-4 py-2 text-2xs text-subtle">
              <span className="flex items-center gap-1">
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd> navigieren
              </span>
              <span className="flex items-center gap-1">
                <Kbd>
                  <CornerDownLeft className="size-3" />
                </Kbd>{" "}
                öffnen
              </span>
              <span className="ml-auto">Ergebnisse gemäss Ihren Berechtigungen</span>
            </div>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
