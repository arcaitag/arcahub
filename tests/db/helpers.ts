import pg from "pg";

/**
 * Datenbanktests laufen gegen eine lokale Postgres-Instanz mit allen Migrationen und Demodaten
 * (scripts/db-reset-local.sh --seed). Jeder Test läuft in einer Transaktion, die am Ende zurückgerollt wird.
 * Die Rolle "authenticated" und die JWT-Claims werden wie bei Supabase gesetzt, damit RLS greift.
 */
export const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/arca" });

export type Q = <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;
export type Ctx = { q: Q; fails: (sql: string, params?: unknown[]) => Promise<string | null>; uid: string };

export async function as<T>(email: string, fn: (c: Ctx) => Promise<T>, opts: { aal?: "aal1" | "aal2" } = {}): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("begin");
    const { rows } = await c.query<{ id: string }>("select id from auth.users where email = $1", [email]);
    if (!rows[0]) throw new Error(`Testbenutzer fehlt: ${email}`);
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: rows[0].id, role: "authenticated", aal: opts.aal ?? "aal2" })]);
    await c.query("set local role authenticated");
    const q: Q = async (sql, params) => (await c.query(sql, params)).rows;
    const fails = async (sql: string, params?: unknown[]) => {
      await c.query("savepoint t");
      try { await c.query(sql, params); await c.query("release savepoint t"); return null; }
      catch (e) { await c.query("rollback to savepoint t"); return (e as Error).message; }
    };
    return await fn({ q, fails, uid: rows[0].id });
  } finally {
    await c.query("rollback").catch(() => {});
    c.release();
  }
}

/** Direkter Zugriff als Datenbankeigentümer (nur für Vorbereitung und Kontrolle). */
export async function admin<T>(fn: (q: Q) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try { return await fn(async (sql, params) => (await c.query(sql, params)).rows); } finally { c.release(); }
}

export const U = {
  gl: "daniel.wyss@arca-hub.example",
  teamleiter: "laura.meier@arca-hub.example",
  it: "sam.keller@arca-hub.example",
  buchhaltung: "nadia.rossi@arca-hub.example",
  lernender: "tim.zuercher@arca-hub.example",
  extern: "marco.bianchi@arca-hub.example",
  superadmin: "admin@arca-hub.example",
  kundeSonnental: "portal.sonnental@arca-hub.example",
  kundeNova: "portal.nova@arca-hub.example",
  kundenadminAlpenblick: "portal.alpenblick@arca-hub.example",
};

export const FINANCE_TABLES = ["time_entry_amounts", "invoices", "invoice_lines", "invoice_corrections", "contract_financials", "license_financials", "project_financials", "service_rates", "customer_rates", "customer_billing", "billing_settings"];
