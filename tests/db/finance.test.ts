import { afterAll, describe, expect, it } from "vitest";
import { as, FINANCE_TABLES, pool, U } from "./helpers";

afterAll(() => pool.end());

describe("Finanzdaten ohne Berechtigung", () => {
  for (const user of [U.it, U.teamleiter, U.lernender, U.extern]) {
    it(`${user} liest keine Finanztabellen`, async () => {
      await as(user, async ({ q }) => {
        for (const t of FINANCE_TABLES) {
          const rows = await q(`select * from public.${t} limit 5`);
          expect(rows, t).toHaveLength(0);
        }
      });
    });
    it(`${user} kann keine Umsatzauswertung und keine Rapporte erzeugen`, async () => {
      await as(user, async ({ q, fails }) => {
        expect(await fails("select public.report_revenue('2026-01-01', '2026-12-31', null)")).toMatch(/Berechtigung/);
        const [c] = await q<{ id: string }>("select id from public.customers where not is_internal limit 1");
        expect(await fails("select public.billing_create_draft($1, '2026-01-01', '2026-12-31', 'ticket', true)", [c.id])).not.toBeNull();
      });
    });
  }

  it("Mitarbeitende ohne Finanzrecht sehen eigene Zeiten, aber keine Beträge", async () => {
    await as(U.it, async ({ q, uid }) => {
      const own = await q("select id from public.time_entries where user_id = $1 limit 5", [uid]);
      expect(own.length).toBeGreaterThan(0);
      const amounts = await q("select * from public.time_entry_amounts where time_entry_id = any($1::uuid[])", [own.map((r) => r.id)]);
      expect(amounts).toHaveLength(0);
    });
  });

  it("Auswertung ohne Finanzrecht enthält keine Betragsfelder", async () => {
    await as(U.teamleiter, async ({ q }) => {
      const [{ r }] = await q<{ r: Record<string, unknown> }>("select public.report_time('2026-01-01', '2026-12-31', null) r");
      expect(JSON.stringify(r)).not.toMatch(/chf|amount|betrag/i);
    });
  });

  it("Geschäftsleitung sieht Beträge", async () => {
    await as(U.gl, async ({ q }) => {
      expect((await q("select * from public.time_entry_amounts limit 1")).length).toBe(1);
      expect((await q("select * from public.service_rates limit 1")).length).toBe(1);
    });
  });

  it("Buchhaltung sieht Rapporte, aber keine Administration", async () => {
    await as(U.buchhaltung, async ({ q, fails }) => {
      expect((await q("select * from public.invoices limit 1")).length).toBe(1);
      expect(await q("select * from public.user_permission_overrides")).toHaveLength(0);
      expect(await fails("update public.app_settings set company_name = 'X'")).toBeNull();
      expect(await q("select company_name from public.app_settings")).toEqual([{ company_name: "Arca-IT AG" }]);
    });
  });
});
