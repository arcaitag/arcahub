import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";

const INLINE = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "application/pdf"]);

/**
 * Liefert eine Datei aus dem privaten Speicher aus.
 * Zugriff wird über RLS (Mitarbeitende) bzw. die Portalfunktion (Kunden) geprüft.
 */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/dateien/[id]">) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Nicht gefunden", { status: 404 });
  const s = await getSession();
  if (!s || !s.isActive || !s.mfaOk) return new NextResponse("Nicht angemeldet", { status: 401 });
  const supabase = await createClient();

  let meta: { storage_path: string; file_name: string; mime_type: string } | null = null;
  if (s.kind === "staff") {
    const { data } = await supabase.from("files").select("storage_path, file_name, mime_type").eq("id", id).maybeSingle();
    meta = data;
  } else if (s.kind === "customer") {
    const { data } = await supabase.rpc("portal_file", { p_file: id });
    const row = Array.isArray(data) ? data[0] : data;
    meta = row ?? null;
  }
  if (!meta) return new NextResponse("Nicht gefunden", { status: 404 });

  const { data: blob, error } = await supabase.storage.from("arca-files").download(meta.storage_path);
  if (error || !blob) return new NextResponse("Nicht gefunden", { status: 404 });

  const inline = INLINE.has(meta.mime_type) && req.nextUrl.searchParams.get("download") !== "1";
  const encoded = encodeURIComponent(meta.file_name).replace(/['()]/g, escape);
  return new NextResponse(blob.stream(), {
    headers: {
      "Content-Type": meta.mime_type,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encoded}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
