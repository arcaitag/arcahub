import "server-only";
import { getSession } from "@/lib/auth";

/** Nur aktive Mitarbeitende mit MFA und Verrechnungsrecht erhalten Rapportdaten. */
export async function billingSession() {
  const s = await getSession();
  if (!s || s.kind !== "staff" || !s.isActive || !s.mfaOk || !s.permissions.has("finance.billing")) return null;
  return s;
}

export const forbidden = () => new Response("Keine Berechtigung", { status: 403, headers: { "Cache-Control": "no-store" } });

export function fileHeaders(type: string, name: string) {
  return { "Content-Type": type, "Content-Disposition": `attachment; filename="${name.replace(/[^a-zA-Z0-9._-]/g, "_")}"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
}
