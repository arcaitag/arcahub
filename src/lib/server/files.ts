import "server-only";
import { createClient } from "@/lib/supabase/server";

export const MAX_FILE_BYTES = 25 * 1024 * 1024;

/** Erlaubte Dateitypen. Aktive Inhalte (HTML, SVG, JS) sind bewusst ausgeschlossen. */
const ALLOWED: Record<string, string[]> = {
  "image/png": ["png"], "image/jpeg": ["jpg", "jpeg"], "image/gif": ["gif"], "image/webp": ["webp"],
  "application/pdf": ["pdf"], "text/plain": ["txt", "log"], "text/csv": ["csv"],
  "application/zip": ["zip"], "application/x-zip-compressed": ["zip"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ["docx"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ["xlsx"],
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": ["pptx"],
  "application/msword": ["doc"], "application/vnd.ms-excel": ["xls"],
  "message/rfc822": ["eml"], "application/vnd.ms-outlook": ["msg"],
  "application/octet-stream": ["msg", "log", "cfg", "conf"],
};

const MAGIC: [string, number[]][] = [
  ["image/png", [0x89, 0x50, 0x4e, 0x47]], ["image/jpeg", [0xff, 0xd8, 0xff]], ["image/gif", [0x47, 0x49, 0x46]],
  ["application/pdf", [0x25, 0x50, 0x44, 0x46]],
];

export function safeFileName(name: string) {
  const base = name.normalize("NFKD").replace(/[^\w.\- ]+/g, "").replace(/\s+/g, "_").replace(/^\.+/, "").slice(-120);
  return base || "datei";
}

export async function validateFile(file: File): Promise<{ ok: true; mime: string } | { ok: false; error: string }> {
  if (!file || typeof file.arrayBuffer !== "function") return { ok: false, error: "Keine Datei" };
  if (file.size === 0) return { ok: false, error: `${file.name}: Datei ist leer` };
  if (file.size > MAX_FILE_BYTES) return { ok: false, error: `${file.name}: grösser als 25 MB` };
  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  let mime = file.type || "application/octet-stream";
  if (!ALLOWED[mime] || !ALLOWED[mime].includes(ext)) {
    // Browser liefern teils generische Typen: über die Endung zuordnen
    const byExt = Object.entries(ALLOWED).find(([, exts]) => exts.includes(ext));
    if (!byExt) return { ok: false, error: `${file.name}: Dateityp nicht erlaubt` };
    mime = byExt[0];
  }
  // Bei Bildern und PDF die Signatur prüfen
  const sig = MAGIC.find(([m]) => m === mime);
  if (sig) {
    const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    if (!sig[1].every((b, i) => head[i] === b)) return { ok: false, error: `${file.name}: Inhalt passt nicht zum Dateityp` };
  }
  return { ok: true, mime };
}

export type FileLinks = { ticket_id?: string | null; document_id?: string | null; asset_id?: string | null; contract_id?: string | null; is_internal?: boolean };

/** Lädt eine Datei in den privaten Speicher und registriert sie. RLS prüft Kunde und Berechtigung. */
export async function storeFile(userId: string, customerId: string, area: string, file: File, links: FileLinks) {
  const v = await validateFile(file);
  if (!v.ok) return { ok: false as const, error: v.error };
  const supabase = await createClient();
  const path = `${customerId}/${area}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const up = await supabase.storage.from("arca-files").upload(path, file, { contentType: v.mime, upsert: false });
  if (up.error) return { ok: false as const, error: "Upload fehlgeschlagen" };
  const { data, error } = await supabase
    .from("files")
    .insert({
      customer_id: customerId, storage_path: path, file_name: file.name.slice(0, 255), mime_type: v.mime, size_bytes: file.size, uploaded_by: userId,
      ticket_id: links.ticket_id ?? null, document_id: links.document_id ?? null, asset_id: links.asset_id ?? null, contract_id: links.contract_id ?? null,
      is_internal: links.is_internal ?? true,
    })
    .select("id")
    .single();
  if (error) {
    await supabase.storage.from("arca-files").remove([path]);
    return { ok: false as const, error: "Datei konnte nicht gespeichert werden" };
  }
  return { ok: true as const, id: data.id as string, mime: v.mime, name: file.name };
}
