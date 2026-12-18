"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionResult } from "@/lib/actions/util";
import { SECRET_PATTERN } from "@/lib/tiptap-schema";
import { ASSET_CATEGORY } from "@/lib/labels";

const uuid = z.uuid();
const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));
const optDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")).transform((v) => (v ? v : null));
const optNum = z.string().optional().transform((v, ctx) => {
  if (!v || !v.trim()) return null;
  const n = Number(v.replace(",", "."));
  if (!Number.isFinite(n) || n < 0) {
    ctx.addIssue({ code: "custom", message: "Ungültige Zahl" });
    return z.NEVER;
  }
  return n;
});
const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}(\/\d{1,2})?$/;
const IPV6 = /^[0-9a-f:]+(\/\d{1,3})?$/i;
const MAC = /^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i;

const assetSchema = z.object({
  name: z.string().trim().min(1, "Bezeichnung fehlt").max(200),
  category: z.enum(Object.keys(ASSET_CATEGORY) as [string, ...string[]], { message: "Kategorie wählen" }),
  customer_id: uuid,
  location_id: uuid.optional().or(z.literal("")).transform((v) => v || null),
  contact_id: uuid.optional().or(z.literal("")).transform((v) => v || null),
  parent_asset_id: uuid.optional().or(z.literal("")).transform((v) => v || null),
  user_name: opt(200), manufacturer: opt(120), model: opt(160), serial_number: opt(120), operating_system: opt(120), cpu: opt(120),
  ram_gb: optNum, storage_gb: optNum,
  ip_address: opt(64).refine((v) => !v || IPV4.test(v) || IPV6.test(v), "Ungültige IP-Adresse"),
  mac_address: opt(32).refine((v) => !v || MAC.test(v), "Ungültige MAC-Adresse (z. B. 00:11:22:33:44:55)"),
  vlan: opt(40), purchase_date: optDate, warranty_until: optDate, supplier: opt(160),
  status: z.enum(["bestellt", "lager", "in_betrieb", "reparatur", "ausser_betrieb", "entsorgt"]).default("in_betrieb"),
  lifecycle: z.enum(["neu", "aktiv", "ersatz_geplant", "end_of_life"]).default("aktiv"),
  notes: opt(5000).refine((v) => !v || !SECRET_PATTERN.test(v), "Notizen: Bitte keine Passwörter oder Schlüssel speichern. Nur einen Verweis auf den Passwortmanager."),
});

function rev(customerId?: string, id?: string) {
  revalidatePath("/inventar");
  if (id) revalidatePath(`/inventar/${id}`);
  if (customerId) revalidatePath(`/kunden/${customerId}`, "layout");
}

export async function saveAsset(id: string | null, fd: FormData): Promise<ActionResult> {
  await assertStaff("assets.manage");
  const raw = Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string"));
  const p = assetSchema.safeParse(raw);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  if (id && p.data.parent_asset_id === id) return { ok: false, error: "Ein Gerät kann nicht sich selbst untergeordnet sein" };
  const supabase = await createClient();
  const q = id ? supabase.from("assets").update(p.data).eq("id", uuid.parse(id)) : supabase.from("assets").insert(p.data);
  const { data, error } = await q.select("id").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(p.data.customer_id, data.id);
  return { ok: true, id: data.id };
}

export async function archiveAsset(id: string, archive = true): Promise<ActionResult> {
  await assertStaff("assets.manage");
  const supabase = await createClient();
  const { data, error } = await supabase.from("assets").update({ archived_at: archive ? new Date().toISOString() : null }).eq("id", uuid.parse(id)).select("customer_id").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(data.customer_id, id);
  return { ok: true };
}

export async function bulkAssetStatus(ids: string[], status: string): Promise<ActionResult> {
  await assertStaff("assets.manage");
  const st = z.enum(["bestellt", "lager", "in_betrieb", "reparatur", "ausser_betrieb", "entsorgt"]).parse(status);
  const supabase = await createClient();
  const { error } = await supabase.from("assets").update({ status: st }).in("id", z.array(uuid).max(500).parse(ids));
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev();
  return { ok: true };
}

/* ---------- CSV-Import ---------- */

const CSV_FIELDS = ["name", "category", "status", "manufacturer", "model", "serial_number", "user_name", "operating_system", "cpu", "ram_gb", "storage_gb", "ip_address", "mac_address", "vlan", "purchase_date", "warranty_until", "supplier", "notes", "location"] as const;
const HEADER_ALIASES: Record<string, (typeof CSV_FIELDS)[number]> = {
  bezeichnung: "name", name: "name", kategorie: "category", category: "category", status: "status", hersteller: "manufacturer", manufacturer: "manufacturer",
  modell: "model", model: "model", seriennummer: "serial_number", serial: "serial_number", serial_number: "serial_number", benutzer: "user_name", user: "user_name",
  betriebssystem: "operating_system", os: "operating_system", cpu: "cpu", prozessor: "cpu", ram: "ram_gb", ram_gb: "ram_gb", "ram (gb)": "ram_gb",
  speicher: "storage_gb", storage_gb: "storage_gb", "speicher (gb)": "storage_gb", ip: "ip_address", "ip-adresse": "ip_address", ip_address: "ip_address",
  mac: "mac_address", "mac-adresse": "mac_address", mac_address: "mac_address", vlan: "vlan", kaufdatum: "purchase_date", purchase_date: "purchase_date",
  garantie: "warranty_until", "garantie bis": "warranty_until", warranty_until: "warranty_until", lieferant: "supplier", supplier: "supplier", notizen: "notes", notes: "notes",
  standort: "location", location: "location",
};

function parseCsv(text: string): string[][] {
  const sep = (text.split("\n")[0].match(/;/g)?.length ?? 0) >= (text.split("\n")[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') inQ = false;
      else cell += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

const chDate = (v: string) => {
  const m = v.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : v.trim();
};
const catFromLabel = (v: string) => {
  const s = v.trim().toLowerCase();
  return Object.entries(ASSET_CATEGORY).find(([k, l]) => k === s || l.toLowerCase() === s)?.[0] ?? "sonstiges";
};

export async function importAssetsCsv(customerId: string, csv: string, dryRun: boolean): Promise<ActionResult<{ valid: number; errors: { line: number; error: string }[]; created?: number }>> {
  await assertStaff("assets.manage");
  const cid = uuid.parse(customerId);
  if (csv.length > 2_000_000) return { ok: false, error: "Datei zu gross (max. 2 MB)" };
  const rows = parseCsv(csv.replace(/^\uFEFF/, ""));
  if (rows.length < 2) return { ok: false, error: "Die Datei enthält keine Datenzeilen" };
  if (rows.length > 2001) return { ok: false, error: "Maximal 2000 Zeilen pro Import" };
  const header = rows[0].map((h) => HEADER_ALIASES[h.trim().toLowerCase()] ?? null);
  if (!header.includes("name")) return { ok: false, error: "Spalte «Bezeichnung» fehlt" };
  const supabase = await createClient();
  const { data: locs } = await supabase.from("locations").select("id, name").eq("customer_id", cid);
  const errors: { line: number; error: string }[] = [];
  const valid: z.infer<typeof assetSchema>[] = [];
  rows.slice(1).forEach((r, i) => {
    const o: Record<string, string> = { customer_id: cid };
    header.forEach((f, j) => { if (f && r[j] !== undefined) o[f] = r[j].trim(); });
    if (o.category !== undefined) o.category = catFromLabel(o.category);
    else o.category = "sonstiges";
    if (o.status) o.status = Object.entries({ bestellt: "bestellt", lager: "lager", "in betrieb": "in_betrieb", in_betrieb: "in_betrieb", reparatur: "reparatur", "ausser betrieb": "ausser_betrieb", ausser_betrieb: "ausser_betrieb", entsorgt: "entsorgt" }).find(([k]) => k === o.status.toLowerCase())?.[1] ?? "in_betrieb";
    for (const k of ["purchase_date", "warranty_until"]) if (o[k]) o[k] = chDate(o[k]);
    if (o.location) {
      const l = (locs ?? []).find((x) => x.name.toLowerCase() === o.location.toLowerCase());
      if (l) o.location_id = l.id;
      delete o.location;
    }
    const p = assetSchema.safeParse(o);
    if (p.success) valid.push(p.data);
    else errors.push({ line: i + 2, error: p.error.issues[0].message });
  });
  if (dryRun || errors.length) return { ok: true, data: { valid: valid.length, errors: errors.slice(0, 50) } };
  const { error } = await supabase.from("assets").insert(valid);
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(cid);
  return { ok: true, data: { valid: valid.length, errors: [], created: valid.length } };
}

export async function lookupAssetParents(customerId: string, excludeId?: string) {
  await assertStaff("assets.view");
  const supabase = await createClient();
  let q = supabase.from("assets").select("id, name, inventory_number").eq("customer_id", uuid.parse(customerId)).is("archived_at", null).order("name");
  if (excludeId) q = q.neq("id", excludeId);
  const { data } = await q;
  return (data ?? []).map((a) => ({ value: a.id, label: a.name, hint: a.inventory_number }));
}
