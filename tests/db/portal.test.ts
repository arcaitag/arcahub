import { afterAll, describe, expect, it } from "vitest";
import { admin, as, pool, U } from "./helpers";

afterAll(() => pool.end());

const STAFF_TABLES = ["tickets", "customers", "contacts", "locations", "time_entries", "documents", "doc_folders", "files", "assets", "contracts", "licenses",
  "ticket_notes", "ticket_messages", "ticket_events", "projects", "project_tasks", "maintenance_plans", "audit_log", "app_settings", "integrations", "email_messages",
  "roles", "role_permissions", "permissions", "user_customer_access", "user_permission_overrides", "calendar_events", "notifications"];

async function customerOf(email: string) {
  return admin(async (q) => (await q<{ customer_id: string }>("select p.customer_id from public.profiles p join auth.users u on u.id = p.id where u.email = $1", [email]))[0].customer_id);
}

describe("Kundenportal: strikte Isolation", () => {
  it("Portalbenutzer lesen keine internen Tabellen direkt", async () => {
    await as(U.kundeSonnental, async ({ q }) => {
      for (const t of STAFF_TABLES) {
        const rows = await q(`select 1 from public.${t} limit 1`).catch(() => []);
        expect(rows, t).toHaveLength(0);
      }
      expect(await q("select * from public.staff_directory()")).toHaveLength(0);
    });
  });

  it("Portalbenutzer sehen nur Tickets der eigenen Firma", async () => {
    const own = await customerOf(U.kundeSonnental);
    await as(U.kundeSonnental, async ({ q }) => {
      const tickets = await q<{ id: string }>("select id from public.portal_tickets()");
      expect(tickets.length).toBeGreaterThan(0);
      const ids = tickets.map((t) => t.id);
      const foreign = await admin((qa) => qa("select count(*)::int n from public.tickets where id = any($1::uuid[]) and customer_id <> $2", [ids, own]));
      expect(foreign[0].n).toBe(0);
    });
  });

  it("Fremde Tickets, Dokumente, Dateien und Rapporte sind nicht abrufbar", async () => {
    const other = await customerOf(U.kundenadminAlpenblick);
    const [t] = await admin((q) => q<{ number: number }>("select number from public.tickets where customer_id = $1 limit 1", [other]));
    const [d] = await admin((q) => q<{ id: string }>("select id from public.documents where customer_id = $1 limit 1", [other]));
    const [i] = await admin((q) => q<{ id: string }>("select id from public.invoices where customer_id = $1 limit 1", [other]));
    await as(U.kundeSonnental, async ({ q, fails }) => {
      expect((await q<{ r: unknown }>("select public.portal_ticket($1) r", [t.number]))[0].r).toBeNull();
      if (d) expect((await q<{ r: unknown }>("select public.portal_document($1) r", [d.id]))[0].r).toBeNull();
      if (i) expect((await q<{ r: unknown }>("select public.portal_report($1) r", [i.id]))[0].r).toBeNull();
      expect(await fails("select public.portal_reply($1, 'x')", [t.number])).toMatch(/nicht gefunden/);
    });
  });

  it("Kunde ohne Firmenrecht sieht nur eigene Tickets, Kundenadmin alle der Firma", async () => {
    const own = await customerOf(U.kundeSonnental);
    const total = (await admin((q) => q<{ n: number }>("select count(*)::int n from public.tickets where customer_id = $1 and archived_at is null and merged_into_id is null", [own])))[0].n;
    const mine = await as(U.kundeSonnental, ({ q }) => q("select id from public.portal_tickets()"));
    expect(mine.length).toBeLessThanOrEqual(total);
    const alp = await customerOf(U.kundenadminAlpenblick);
    const totalAlp = (await admin((q) => q<{ n: number }>("select count(*)::int n from public.tickets where customer_id = $1 and archived_at is null and merged_into_id is null", [alp])))[0].n;
    const all = await as(U.kundenadminAlpenblick, ({ q }) => q("select id from public.portal_tickets()"));
    expect(all.length).toBe(totalAlp);
  });

  it("Interne Notizen und interne Nachrichten erscheinen nie im Portal", async () => {
    const alp = await customerOf(U.kundenadminAlpenblick);
    const marker = "GEHEIM-" + Math.random().toString(36).slice(2);
    await admin(async (q) => {
      await q("begin");
      try {
        const [t] = await q<{ id: string; number: number }>("select id, number from public.tickets where customer_id = $1 and archived_at is null and merged_into_id is null limit 1", [alp]);
        const [u] = await q<{ id: string }>("select id from auth.users where email = $1", [U.teamleiter]);
        await q("insert into public.ticket_notes (ticket_id, author_id, body) values ($1, $2, $3)", [t.id, u.id, marker + " Notiz"]);
        await q("insert into public.ticket_messages (ticket_id, author_id, direction, channel, body) values ($1, $2, 'outbound', 'intern', $3)", [t.id, u.id, marker + " Nachricht"]);
        await q("insert into public.files (customer_id, storage_path, file_name, mime_type, size_bytes, ticket_id, is_internal) values ($1, $2, $3, 'text/plain', 1, $4, true)", [alp, `${alp}/tickets/${marker}.txt`, marker + ".txt", t.id]);
        const [p] = await q<{ id: string }>("select id from auth.users where email = $1", [U.kundenadminAlpenblick]);
        await q("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: p.id, role: "authenticated", aal: "aal2" })]);
        await q("set local role authenticated");
        const [{ r }] = await q<{ r: unknown }>("select public.portal_ticket($1) r", [t.number]);
        expect(r).not.toBeNull();
        expect(JSON.stringify(r)).not.toContain(marker);
      } finally { await q("rollback"); }
    });
  });

  it("Rapporte ohne Beträge liefern keine Beträge aus", async () => {
    const alp = await customerOf(U.kundenadminAlpenblick);
    await admin(async (q) => {
      await q("begin");
      try {
        const [i] = await q<{ id: string }>("select id from public.invoices where customer_id = $1 and status in ('freigegeben','verrechnet') limit 1", [alp]);
        await q("update public.invoices set released_to_customer = true, released_with_amounts = false where id = $1", [i.id]);
        const [p] = await q<{ id: string }>("select id from auth.users where email = $1", [U.kundenadminAlpenblick]);
        await q("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: p.id, role: "authenticated", aal: "aal2" })]);
        await q("set local role authenticated");
        const [{ r }] = await q<{ r: { total_chf: unknown; lines: { amount_chf: number; rate_chf: number; line_type: string }[] } }>("select public.portal_report($1) r", [i.id]);
        expect(r.total_chf).toBeNull();
        expect(r.lines.every((l) => l.amount_chf === 0 && l.rate_chf === 0 && l.line_type === "zeit")).toBe(true);
        const list = await q<{ total_chf: unknown }>("select total_chf from public.portal_reports() where id = $1", [i.id]);
        expect(list[0].total_chf).toBeNull();
      } finally { await q("rollback"); }
    });
  });

  it("Mitarbeitende mit Kundeneinschränkung sehen nur zugewiesene Kunden", async () => {
    const allowed = await admin(async (q) => (await q<{ customer_id: string }>("select a.customer_id from public.user_customer_access a join auth.users u on u.id = a.user_id where u.email = $1", [U.extern])).map((r) => r.customer_id));
    await as(U.extern, async ({ q }) => {
      const custs = await q<{ id: string; is_internal: boolean }>("select id, is_internal from public.customers");
      expect(custs.filter((c) => !c.is_internal).every((c) => allowed.includes(c.id))).toBe(true);
      const tickets = await q<{ customer_id: string }>("select customer_id from public.tickets");
      expect(tickets.every((t) => allowed.includes(t.customer_id))).toBe(true);
      const log = await q("select 1 from public.audit_log limit 1");
      expect(log).toHaveLength(0);
    });
  });
});
