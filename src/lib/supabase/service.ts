import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Privilegierter Client – NUR für Systemprozesse ohne Benutzerkontext
 * (E-Mail-Abruf per Cron). Niemals in Benutzeraktionen verwenden.
 */
export function createServiceClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY ist nicht konfiguriert");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
