import { Download } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { listAssets, type AssetFilter } from "@/lib/data/assets";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AssetTable } from "@/components/assets/asset-table";
import { AssetFilters } from "@/components/assets/filters";
import { ImportAssetsButton } from "@/components/assets/import";
import { NewAssetButton } from "@/components/assets/asset-form";

export const metadata = { title: "Inventar" };

export default async function Inventory({ searchParams }: { searchParams: Promise<AssetFilter> }) {
  const s = await requireStaff("assets.view");
  const sp = await searchParams;
  const supabase = await createClient();
  const [rows, customers] = await Promise.all([listAssets(sp), supabase.from("customers").select("id, name").is("archived_at", null).order("name")]);
  const canManage = s.permissions.has("assets.manage");
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => typeof v === "string" && v) as [string, string][]).toString();
  return (
    <>
      <PageHeader
        title="Inventar"
        description={`${rows.length} Geräte`}
        actions={
          <>
            <Button asChild><a href={`/api/inventar/export${qs ? `?${qs}` : ""}`}><Download /> CSV-Export</a></Button>
            {canManage && <ImportAssetsButton />}
            {canManage && <NewAssetButton />}
          </>
        }
      />
      <Card className="overflow-hidden">
        <AssetFilters customers={customers.data ?? []} />
        <AssetTable rows={rows} canManage={canManage} />
      </Card>
    </>
  );
}
