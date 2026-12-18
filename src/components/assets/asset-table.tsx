"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { QrCode, Download } from "lucide-react";
import { DataTable, columnHelper, type DataColumn } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { bulkAssetStatus } from "@/lib/actions/assets";
import { ASSET_CATEGORY, ASSET_STATUS } from "@/lib/labels";
import { fmtDate } from "@/lib/format";
import type { AssetRow } from "@/lib/data/assets";

const h = columnHelper<AssetRow>();

export function AssetTable({ rows, showCustomer = true, canManage, network = false }: { rows: AssetRow[]; showCustomer?: boolean; canManage: boolean; network?: boolean }) {
  const router = useRouter();
  const [sel, setSel] = React.useState<string[]>([]);
  const today = new Date().toISOString().slice(0, 10);
  const columns = React.useMemo<DataColumn<AssetRow>[]>(() => {
    const c: DataColumn<AssetRow>[] = [
      h.accessor("inventory_number", { header: "Inventar-Nr.", cell: (x) => <span className="font-mono text-xs text-subtle">{x.getValue()}</span>, meta: { className: "w-28" } }),
      h.accessor("name", {
        header: "Bezeichnung",
        cell: (x) => (
          <div className="min-w-0">
            <Link href={`/inventar/${x.row.original.id}`} className="font-medium hover:text-brand">{x.getValue()}</Link>
            <div className="truncate text-xs text-subtle">{[x.row.original.manufacturer, x.row.original.model].filter(Boolean).join(" ") || ASSET_CATEGORY[x.row.original.category]}</div>
          </div>
        ),
      }),
      h.accessor("category", { header: "Kategorie", cell: (x) => <span className="text-muted">{ASSET_CATEGORY[x.getValue()]}</span>, meta: { className: "hidden md:table-cell" } }),
    ];
    if (showCustomer) c.push(h.accessor("customer_name", { header: "Kunde", cell: (x) => <span className="text-muted">{x.getValue()}</span>, meta: { className: "hidden lg:table-cell" } }));
    if (network) {
      c.push(
        h.accessor("ip_address", { header: "IP-Adresse", cell: (x) => <span className="font-mono text-xs">{x.getValue() ?? "–"}</span> }),
        h.accessor("mac_address", { header: "MAC", cell: (x) => <span className="font-mono text-xs text-muted">{x.getValue() ?? "–"}</span>, meta: { className: "hidden lg:table-cell" } }),
        h.accessor("vlan", { header: "VLAN", cell: (x) => <span className="text-muted">{x.getValue() ?? "–"}</span>, meta: { className: "w-20" } }),
      );
    } else {
      c.push(
        h.accessor("user_name", { header: "Benutzer", cell: (x) => <span className="text-muted">{x.getValue() ?? x.row.original.location ?? "–"}</span>, meta: { className: "hidden xl:table-cell" } }),
        h.accessor("warranty_until", {
          header: "Garantie",
          cell: (x) => {
            const v = x.getValue();
            if (!v) return <span className="text-subtle">–</span>;
            return <span className={v < today ? "text-[var(--tone-red-fg)]" : "text-muted"}>{fmtDate(v)}</span>;
          },
          meta: { className: "hidden lg:table-cell w-28" },
        }),
      );
    }
    c.push(h.accessor("status", { header: "Status", cell: (x) => <Badge tone={ASSET_STATUS[x.getValue()]?.tone} dot>{ASSET_STATUS[x.getValue()]?.label}</Badge>, meta: { className: "w-32" } }));
    return c;
  }, [showCustomer, network, today]);

  const ids = sel.join(",");
  return (
    <>
      {sel.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-brand-soft/50 px-3 py-2 text-sm">
          <span className="font-medium">{sel.length} ausgewählt</span>
          <Button size="sm" asChild><a href={`/druck/etiketten?ids=${ids}`} target="_blank" rel="noopener"><QrCode /> Etiketten</a></Button>
          <Button size="sm" asChild><a href={`/api/inventar/export?ids=${ids}`}><Download /> CSV</a></Button>
          {canManage && (
            <Select
              className="h-8 w-[calc(50%-0.25rem)] sm:w-[160px]"
              aria-label="Status setzen"
              value=""
              onChange={async (e) => {
                const r = await bulkAssetStatus(sel, e.target.value);
                if (!r.ok) toast.error(r.error);
                else { toast.success("Status aktualisiert"); router.refresh(); }
              }}
            >
              <option value="" disabled>Status setzen …</option>
              {Object.entries(ASSET_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </Select>
          )}
        </div>
      )}
      <DataTable data={rows} columns={columns} rowHref={(r) => `/inventar/${r.id}`} selectable onSelectionChange={setSel} empty="Keine Geräte gefunden" />
    </>
  );
}
