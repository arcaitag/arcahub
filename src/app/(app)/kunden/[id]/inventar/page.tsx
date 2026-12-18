import { Download, QrCode } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { listAssets, type AssetFilter } from "@/lib/data/assets";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AssetTable } from "@/components/assets/asset-table";
import { AssetFilters } from "@/components/assets/filters";
import { ImportAssetsButton } from "@/components/assets/import";
import { NewAssetButton } from "@/components/assets/asset-form";
import { ASSET_CATEGORY } from "@/lib/labels";

export const metadata = { title: "Inventar" };

export default async function CustomerInventory({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<AssetFilter> }) {
  const s = await requireStaff("assets.view");
  const { id } = await params;
  const sp = await searchParams;
  const rows = await listAssets({ ...sp, kunde: id });
  const canManage = s.permissions.has("assets.manage");
  const byCat = new Map<string, number>();
  for (const r of rows) byCat.set(r.category, (byCat.get(r.category) ?? 0) + 1);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5 text-xs text-muted">
          {[...byCat.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => (
            <span key={k} className="rounded-md border border-border bg-surface px-2 py-1"><span className="tabular font-medium text-fg">{n}</span> {ASSET_CATEGORY[k]}</span>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button asChild><a href={`/druck/etiketten?kunde=${id}`} target="_blank" rel="noopener"><QrCode /> Etiketten</a></Button>
          <Button asChild><a href={`/api/inventar/export?kunde=${id}`}><Download /> CSV</a></Button>
          {canManage && <ImportAssetsButton customerId={id} />}
          {canManage && <NewAssetButton customerId={id} />}
        </div>
      </div>
      <Card className="overflow-hidden">
        <AssetFilters />
        <AssetTable rows={rows} canManage={canManage} showCustomer={false} />
      </Card>
    </div>
  );
}
