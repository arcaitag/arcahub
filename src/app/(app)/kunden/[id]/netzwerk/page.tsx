import Link from "next/link";
import { Network } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { listAssets } from "@/lib/data/assets";
import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/misc";
import { AssetTable } from "@/components/assets/asset-table";

export const metadata = { title: "Netzwerk" };

const NET_CATS = new Set(["firewall", "switch", "access_point"]);

export default async function CustomerNetwork({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff("assets.view");
  const { id } = await params;
  const supabase = await createClient();
  const [all, docs] = await Promise.all([
    listAssets({ kunde: id }),
    supabase.from("documents").select("id, title").eq("customer_id", id).is("archived_at", null).or("tags.cs.{netzwerk},title.ilike.%netzwerk%").limit(10),
  ]);
  const rows = all.filter((a) => a.ip_address || NET_CATS.has(a.category));
  const infra = rows.filter((a) => NET_CATS.has(a.category));
  const vlans = new Map<string, number>();
  for (const r of rows) vlans.set(r.vlan ?? "ohne VLAN", (vlans.get(r.vlan ?? "ohne VLAN") ?? 0) + 1);
  if (!rows.length) return <Card><EmptyState icon={<Network />} title="Keine Netzwerkgeräte erfasst" description="Geräte mit IP-Adresse oder Netzwerkkategorie erscheinen hier automatisch." /></Card>;
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
      <Card className="overflow-hidden">
        <CardHeader title="Adressen" description={`${rows.length} Geräte mit Netzwerkangaben`} />
        <div className="border-t border-border">
          <AssetTable rows={[...rows].sort((a, b) => ipKey(a.ip_address) - ipKey(b.ip_address))} canManage={s.permissions.has("assets.manage")} showCustomer={false} network />
        </div>
      </Card>
      <div className="space-y-5">
        <Card>
          <CardHeader title="VLANs" />
          <ul className="divide-y divide-border border-t border-border text-sm">
            {[...vlans.entries()].sort().map(([v, n]) => (
              <li key={v} className="flex justify-between px-4 py-2"><span>{v === "ohne VLAN" ? <span className="text-subtle">ohne VLAN</span> : `VLAN ${v}`}</span><span className="tabular text-muted">{n}</span></li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Netzwerkinfrastruktur" />
          <ul className="divide-y divide-border border-t border-border text-sm">
            {infra.length ? infra.map((a) => (
              <li key={a.id} className="px-4 py-2"><Link href={`/inventar/${a.id}`} className="font-medium hover:text-brand">{a.name}</Link><div className="text-xs text-subtle">{[a.manufacturer, a.model].filter(Boolean).join(" ")}</div></li>
            )) : <li className="px-4 py-3 text-subtle">Keine Firewall, Switches oder Access Points erfasst</li>}
          </ul>
        </Card>
        {(docs.data ?? []).length > 0 && (
          <Card>
            <CardHeader title="Netzwerkdokumentation" />
            <ul className="border-t border-border py-1 text-sm">
              {(docs.data ?? []).map((d) => <li key={d.id}><Link href={`/dokumentation/${d.id}`} className="block px-4 py-1.5 hover:bg-surface-2">{d.title}</Link></li>)}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}

function ipKey(ip: string | null) {
  if (!ip) return Number.MAX_SAFE_INTEGER;
  const p = ip.split("/")[0].split(".").map(Number);
  return p.length === 4 ? ((p[0] * 256 + p[1]) * 256 + p[2]) * 256 + p[3] : Number.MAX_SAFE_INTEGER - 1;
}
