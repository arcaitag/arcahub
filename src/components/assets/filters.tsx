"use client";
import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { Input, Select } from "@/components/ui/input";
import { ASSET_CATEGORY, ASSET_STATUS } from "@/lib/labels";

export function AssetFilters({ customers }: { customers?: { id: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [q, setQ] = React.useState(sp.get("q") ?? "");
  const set = React.useCallback(
    (k: string, v: string) => {
      const n = new URLSearchParams(sp.toString());
      if (v) n.set(k, v);
      else n.delete(k);
      router.replace(`${pathname}${n.size ? `?${n}` : ""}`, { scroll: false });
    },
    [sp, pathname, router],
  );
  React.useEffect(() => {
    const t = setTimeout(() => q !== (sp.get("q") ?? "") && set("q", q.trim()), 300);
    return () => clearTimeout(t);
  }, [q, sp, set]);
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
      <div className="relative w-full sm:max-w-[260px]">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, Inventar-Nr., Seriennummer" className="pl-8" aria-label="Geräte suchen" />
      </div>
      {customers && (
        <Select value={sp.get("kunde") ?? ""} onChange={(e) => set("kunde", e.target.value)} className="w-[180px]" aria-label="Kunde">
          <option value="">Alle Kunden</option>
          {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      )}
      <Select value={sp.get("kategorie") ?? ""} onChange={(e) => set("kategorie", e.target.value)} className="w-[156px]" aria-label="Kategorie">
        <option value="">Alle Kategorien</option>
        {Object.entries(ASSET_CATEGORY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </Select>
      <Select value={sp.get("status") ?? ""} onChange={(e) => set("status", e.target.value)} className="w-[140px]" aria-label="Status">
        <option value="">Alle Status</option>
        {Object.entries(ASSET_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
      </Select>
      <Select value={sp.get("garantie") ?? ""} onChange={(e) => set("garantie", e.target.value)} className="w-[170px]" aria-label="Garantie">
        <option value="">Garantie: alle</option>
        <option value="bald">Läuft in 90 Tagen ab</option>
        <option value="abgelaufen">Abgelaufen</option>
      </Select>
      <label className="ml-auto flex items-center gap-2 text-sm text-muted">
        <input type="checkbox" checked={sp.get("archiv") === "1"} onChange={(e) => set("archiv", e.target.checked ? "1" : "")} className="accent-[var(--brand)]" />
        Archiv
      </label>
    </div>
  );
}
