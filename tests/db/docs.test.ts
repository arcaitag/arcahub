import { afterAll, describe, expect, it } from "vitest";
import { as, pool, U } from "./helpers";

afterAll(() => pool.end());

describe("Keine Zugangsdaten in der Dokumentation", () => {
  it("Dokumente mit Passwörtern werden von der Datenbank abgelehnt", async () => {
    await as(U.it, async ({ q, fails }) => {
      const [d] = await q<{ id: string }>("select id from public.documents where space = 'customer' and archived_at is null limit 1");
      expect(await fails("update public.documents set content_text = 'Admin Passwort: Sommer2026!' where id = $1", [d.id])).toMatch(/Zugangsdaten/);
      expect(await fails("update public.documents set content_text = '-----BEGIN RSA PRIVATE KEY----- abc' where id = $1", [d.id])).toMatch(/Zugangsdaten/);
      expect(await fails("update public.documents set content_text = 'Zugang siehe Passwortmanager, Eintrag Firewall Hauptsitz' where id = $1", [d.id])).toBeNull();
    });
  });
  it("Notizen in Inventar und Lizenzen werden geprüft", async () => {
    await as(U.gl, async ({ q, fails }) => {
      const [a] = await q<{ id: string }>("select id from public.assets limit 1");
      expect(await fails("update public.assets set notes = 'pwd=Geheim123' where id = $1", [a.id])).toMatch(/Passwortmanager/);
      const [l] = await q<{ id: string }>("select id from public.licenses limit 1");
      if (l) expect(await fails("update public.licenses set license_reference = 'API-Key: abcd1234efgh' where id = $1", [l.id])).toMatch(/Passwortmanager/);
    });
  });
});
