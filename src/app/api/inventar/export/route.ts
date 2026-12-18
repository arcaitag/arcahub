import { type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { listAssets } from "@/lib/data/assets";
import { createClient } from "@/lib/supabase/server";
import { csvResponse, toCsv } from "@/lib/server/csv";
import { ASSET_CATEGORY, ASSET_STATUS, LIFECYCLE } from "@/lib/labels";
import { fmtDate } from "@/lib/format";

export async function GET(req: NextRequest) {
  const s = await getSession();
  if (!s || s.kind !== "staff" || !s.isActive || !s.mfaOk || !s.permissions.has("assets.view")) return new Response("Keine Berechtigung", { status: 403 });
  const sp = req.nextUrl.searchParams;
  const f = { q: sp.get("q") ?? undefined, kunde: sp.get("kunde") ?? undefined, kategorie: sp.get("kategorie") ?? undefined, status: sp.get("status") ?? undefined, garantie: sp.get("garantie") ?? undefined };
  let rows = await listAssets(f);
  const ids = sp.get("ids")?.split(",").filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  if (ids?.length) rows = rows.filter((r) => ids.includes(r.id));
  const supabase = await createClient();
  await supabase.rpc("log_export", { p_kind: "inventar_csv", p_count: rows.length, p_filter: f });
  const csv = toCsv(
    ["Inventarnummer", "Bezeichnung", "Kategorie", "Kunde", "Standort", "Status", "Lebenszyklus", "Benutzer", "Hersteller", "Modell", "Seriennummer", "Betriebssystem", "IP-Adresse", "MAC-Adresse", "VLAN", "Garantie bis"],
    rows.map((r) => [r.inventory_number, r.name, ASSET_CATEGORY[r.category], r.customer_name, r.location, ASSET_STATUS[r.status]?.label, LIFECYCLE[r.lifecycle], r.user_name, r.manufacturer, r.model, r.serial_number, r.operating_system, r.ip_address, r.mac_address, r.vlan, r.warranty_until ? fmtDate(r.warranty_until) : ""]),
  );
  return csvResponse(`inventar-${new Date().toISOString().slice(0, 10)}.csv`, csv);
}
