import { afterAll, describe, expect, it } from "vitest";
import { admin, as, pool, U } from "./helpers";

afterAll(() => pool.end());
const roleId = (key: string) => admin(async (q) => (await q<{ id: string }>("select id from public.roles where key = $1", [key]))[0].id);

describe("Schutz gegen Rechteausweitung", () => {
  it("Mitarbeitende können ihre Rolle nicht ändern", async () => {
    const gl = await roleId("geschaeftsleitung");
    await as(U.it, async ({ q, uid, fails }) => {
      const err = await fails("update public.profiles set role_id = $1 where id = $2", [gl, uid]);
      const [p] = await q<{ key: string }>("select r.key from public.profiles p join public.roles r on r.id = p.role_id where p.id = $1", [uid]);
      expect(err !== null || p.key === "it_mitarbeiter").toBe(true);
      expect(p.key).toBe("it_mitarbeiter");
    });
  });

  it("Niemand setzt eigene Ausnahmen, auch die Geschäftsleitung nicht", async () => {
    await as(U.gl, async ({ fails, uid }) => {
      expect(await fails("insert into public.user_permission_overrides (user_id, permission_key, granted) values ($1, 'admin.users', true)", [uid])).toMatch(/selbst/);
    });
    await as(U.teamleiter, async ({ fails, uid }) => {
      expect(await fails("insert into public.user_permission_overrides (user_id, permission_key, granted) values ($1, 'finance.billing', true)", [uid])).not.toBeNull();
    });
  });

  it("Ohne admin.permissions keine Rollen mit Finanz- oder Verwaltungsrechten vergeben", async () => {
    await as(U.teamleiter, async ({ fails }) => {
      expect(await fails("select public.admin_create_user('x1@arca-hub.example', 'X', 'buchhaltung', 'Aa1-xxxxxxxxxxxx')")).toMatch(/Berechtigung/);
      expect(await fails("select public.admin_create_user('x2@arca-hub.example', 'X', 'superadmin', 'Aa1-xxxxxxxxxxxx')")).toMatch(/Berechtigung/);
    });
  });

  it("Neue Mitarbeitende erhalten keine Finanzrechte", async () => {
    await as(U.gl, async ({ q }) => {
      const [{ id }] = await q<{ id: string }>("select public.admin_create_user('neu.test@arca-hub.example', 'Neu Test', 'it_mitarbeiter', 'Aa1-xxxxxxxxxxxx') as id");
      const perms = await q<{ permission_key: string }>(
        "select rp.permission_key from public.profiles p join public.role_permissions rp on rp.role_id = p.role_id join public.permissions pe on pe.key = rp.permission_key where p.id = $1 and pe.is_financial", [id]);
      expect(perms).toHaveLength(0);
      const [p] = await q<{ must_change_password: boolean }>("select must_change_password from public.profiles where id = $1", [id]);
      expect(p.must_change_password).toBe(true);
    });
  });

  it("Rechte des Superadministrators sind fest", async () => {
    const sa = await roleId("superadmin");
    await as(U.gl, async ({ fails }) => {
      expect(await fails("delete from public.role_permissions where role_id = $1 and permission_key = 'tickets.view'", [sa])).toMatch(/fest/);
    });
  });

  it("Deaktivierte Konten verlieren alle Rechte, auch individuelle Freigaben", async () => {
    await admin(async (q) => {
      await q("begin");
      try {
        const [{ id }] = await q<{ id: string }>("select id from auth.users where email = $1", [U.it]);
        await q("insert into public.user_permission_overrides (user_id, permission_key, granted) values ($1, 'tickets.view', true) on conflict do nothing", [id]);
        await q("update public.profiles set is_active = false where id = $1", [id]);
        await q("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: id, role: "authenticated", aal: "aal2" })]);
        await q("set local role authenticated");
        const [{ has }] = await q<{ has: boolean }>("select public.has_perm('tickets.view') as has");
        expect(has).toBe(false);
        expect(await q("select id from public.tickets limit 1")).toHaveLength(0);
      } finally { await q("rollback"); }
    });
  });

  it("Rollenwechsel des letzten Superadministrators wird verhindert", async () => {
    const it_ = await roleId("it_mitarbeiter");
    await as(U.gl, async ({ fails, q }) => {
      const [sa] = await q<{ id: string }>("select p.id from public.profiles p join public.roles r on r.id = p.role_id where r.key = 'superadmin' and p.is_active");
      expect(await fails("update public.profiles set role_id = $1 where id = $2", [it_, sa.id])).toMatch(/Superadministrator/);
    });
  });
});
