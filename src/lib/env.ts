import "server-only";

/** Serverseitige Konfiguration. Geheimnisse werden nie an den Client übergeben. */
export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL!,
  supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  appEnv: (process.env.ARCA_ENV ?? "development") as "development" | "staging" | "production",
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000"),
};

/** Freier Rollenwechsel ist ausschliesslich ausserhalb der Produktion möglich. */
export function devRoleSwitchEnabled() {
  return env.appEnv === "development" && process.env.NODE_ENV !== "production" && process.env.ARCA_DEV_ROLE_SWITCH === "true" && !!process.env.ARCA_SEED_PASSWORD;
}

export function graphConfigured() {
  return !!(process.env.GRAPH_TENANT_ID && process.env.GRAPH_CLIENT_ID && process.env.GRAPH_CLIENT_SECRET && process.env.SUPABASE_SECRET_KEY);
}
