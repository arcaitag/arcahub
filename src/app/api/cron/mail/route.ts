import { timingSafeEqual } from "node:crypto";
import { graphConfigured } from "@/lib/env";
import { createServiceClient } from "@/lib/supabase/service";
import { fetchUnread, markRead, sendMail } from "@/lib/server/graph";

export const dynamic = "force-dynamic";

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  if (!secret) return false;
  const a = Buffer.from(got), b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * E-Mail-Abruf und -Versand (Vercel Cron; im Hobby-Plan täglich, für den Produktivbetrieb alle 5 Minuten im Pro-Plan).
 * Läuft nur, wenn (1) der Aufruf das CRON_SECRET trägt, (2) alle Graph-Secrets gesetzt sind und
 * (3) die Integration «microsoft_graph_mail» in der Administration freigegeben ist. Sonst passiert nichts.
 */
export async function GET(req: Request) {
  if (!authorized(req)) return new Response("Nicht autorisiert", { status: 401 });
  if (!graphConfigured()) return Response.json({ aktiv: false, grund: "Zugangsdaten nicht hinterlegt" }, { status: 503 });
  const db = createServiceClient();
  const { data: integ } = await db.from("integrations").select("enabled").eq("key", "microsoft_graph_mail").maybeSingle();
  if (!integ?.enabled) return Response.json({ aktiv: false, grund: "Integration nicht freigegeben" }, { status: 503 });

  const result = { abgerufen: 0, verarbeitet: 0, gesendet: 0, fehler: [] as string[] };
  try {
    const { token, messages } = await fetchUnread();
    result.abgerufen = messages.length;
    for (const m of messages) {
      const { error } = await db.rpc("ingest_inbound_email", { p: m });
      if (error) { result.fehler.push(`Eingang: ${error.message.slice(0, 120)}`); continue; }
      await markRead(token, m.graph_message_id);
      result.verarbeitet++;
    }
    const { data: outbox } = await db.from("email_messages").select("id, to_addresses, subject, body_text, in_reply_to, ticket_id").eq("direction", "outbound").eq("status", "ausstehend").order("created_at").limit(25);
    for (const o of outbox ?? []) {
      try {
        await sendMail(token, { to: o.to_addresses, subject: o.subject, body: o.body_text, inReplyTo: o.in_reply_to });
        await db.from("email_messages").update({ status: "gesendet" }).eq("id", o.id);
        await db.from("ticket_messages").update({ email_status: "gesendet" }).eq("ticket_id", o.ticket_id).eq("channel", "email").eq("email_status", "ausstehend").eq("body", o.body_text);
        result.gesendet++;
      } catch (e) {
        await db.from("email_messages").update({ status: "fehler", status_reason: (e as Error).message.slice(0, 200) }).eq("id", o.id);
        result.fehler.push((e as Error).message.slice(0, 120));
      }
    }
    await db.from("integrations").update({ last_sync_at: new Date().toISOString(), last_status: result.fehler.length ? `${result.fehler.length} Fehler` : "ok" }).eq("key", "microsoft_graph_mail");
  } catch (e) {
    await db.from("integrations").update({ last_status: (e as Error).message.slice(0, 200) }).eq("key", "microsoft_graph_mail");
    return Response.json({ ...result, fehler: [...result.fehler, (e as Error).message] }, { status: 502 });
  }
  return Response.json(result);
}
