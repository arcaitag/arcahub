import QRCode from "qrcode";
import { requireStaff } from "@/lib/auth";
import { listAssets } from "@/lib/data/assets";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { ArcaLogo } from "@/components/app/logo";
import { PrintButton } from "@/components/docs/print-view";
import { ASSET_CATEGORY } from "@/lib/labels";

export const metadata = { title: "Etiketten" };

export default async function Labels({ searchParams }: { searchParams: Promise<{ ids?: string; kunde?: string }> }) {
  await requireStaff("assets.view");
  const sp = await searchParams;
  const ids = (sp.ids ?? "").split(",").filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  let rows = await listAssets({ kunde: sp.kunde && /^[0-9a-f-]{36}$/i.test(sp.kunde) ? sp.kunde : undefined });
  if (ids.length) rows = rows.filter((r) => ids.includes(r.id));
  rows = rows.slice(0, 300);
  const supabase = await createClient();
  await supabase.rpc("log_export", { p_kind: "inventar_etiketten", p_count: rows.length, p_filter: { kunde: sp.kunde ?? null, ids: ids.length } });
  const labels = await Promise.all(
    rows.map(async (r) => ({ ...r, svg: await QRCode.toString(`${env.appUrl}/inventar/${r.id}`, { type: "svg", margin: 0, errorCorrectionLevel: "M" }) })),
  );
  return (
    <div className="min-h-screen bg-surface-2 print:bg-white">
      <div className="no-print sticky top-0 z-10 flex items-center justify-between border-b border-border bg-surface px-6 py-3">
        <span className="text-sm text-muted">{labels.length} Etiketten · Format A4, 3 × 8 (70 × 37 mm)</span>
        <PrintButton />
      </div>
      <div className="labels mx-auto my-6 grid w-[210mm] grid-cols-3 bg-white shadow-md print:my-0 print:shadow-none">
        {labels.map((l) => (
          <div key={l.id} className="flex h-[37mm] items-center gap-3 overflow-hidden border border-dashed border-[#e5e5e5] px-[4mm] print:border-transparent">
            <div className="size-[26mm] shrink-0 [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: l.svg }} />
            <div className="min-w-0 text-[#111]">
              <ArcaLogo className="mb-1 h-[9px] w-auto text-[#AB2626]" />
              <div className="font-mono text-[12px] font-semibold">{l.inventory_number}</div>
              <div className="truncate text-[10px]">{l.name}</div>
              <div className="truncate text-[9px] text-[#666]">{ASSET_CATEGORY[l.category]} · {l.customer_name}</div>
              <div className="mt-0.5 text-[8px] text-[#888]">Support: support@arca-it.ch</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
