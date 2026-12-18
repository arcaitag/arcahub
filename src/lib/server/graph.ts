import "server-only";

/**
 * Minimaler Microsoft-Graph-Client (Client-Credentials) für das Postfach support@arca-it.ch.
 * Wird nur verwendet, wenn die Integration freigegeben ist und alle Secrets serverseitig gesetzt sind.
 * Benötigte Anwendungsberechtigungen (Entra): Mail.ReadWrite und Mail.Send, beschränkt per
 * Application Access Policy auf das Support-Postfach.
 */
const GRAPH = "https://graph.microsoft.com/v1.0";

async function token() {
  const res = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(process.env.GRAPH_TENANT_ID!)}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.GRAPH_CLIENT_ID!, client_secret: process.env.GRAPH_CLIENT_SECRET!, scope: "https://graph.microsoft.com/.default", grant_type: "client_credentials" }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Graph-Anmeldung fehlgeschlagen (${res.status})`);
  return ((await res.json()) as { access_token: string }).access_token;
}

const mailbox = () => encodeURIComponent(process.env.GRAPH_MAILBOX ?? "support@arca-it.ch");

type GraphMessage = {
  id: string; internetMessageId?: string; subject?: string; conversationId?: string; receivedDateTime?: string;
  from?: { emailAddress?: { address?: string; name?: string } }; toRecipients?: { emailAddress?: { address?: string } }[]; ccRecipients?: { emailAddress?: { address?: string } }[];
  body?: { contentType?: string; content?: string }; uniqueBody?: { content?: string }; hasAttachments?: boolean;
  internetMessageHeaders?: { name: string; value: string }[];
};

function htmlToText(html: string) {
  return html.replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|tr)>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/\n{3,}/g, "\n\n").trim();
}

/** Liest ungelesene Nachrichten aus dem Posteingang und wandelt sie in das Format von ingest_inbound_email. */
export async function fetchUnread(limit = 25) {
  const t = await token();
  const url = `${GRAPH}/users/${mailbox()}/mailFolders/inbox/messages?$filter=isRead eq false&$top=${limit}&$orderby=receivedDateTime asc&$select=id,internetMessageId,subject,conversationId,receivedDateTime,from,toRecipients,ccRecipients,body,hasAttachments,internetMessageHeaders`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${t}`, Prefer: 'outlook.body-content-type="text"' }, cache: "no-store" });
  if (!res.ok) throw new Error(`Graph-Abruf fehlgeschlagen (${res.status})`);
  const items = ((await res.json()) as { value: GraphMessage[] }).value;
  return {
    token: t,
    messages: items.map((m) => {
      const h = (n: string) => m.internetMessageHeaders?.find((x) => x.name.toLowerCase() === n)?.value ?? null;
      const body = m.body?.contentType === "html" ? htmlToText(m.body?.content ?? "") : (m.body?.content ?? "");
      return {
        graph_message_id: m.id, internet_message_id: m.internetMessageId ?? null, subject: m.subject ?? "", conversation_id: m.conversationId ?? null,
        received_at: m.receivedDateTime ?? null, from_address: m.from?.emailAddress?.address ?? "", from_name: m.from?.emailAddress?.name ?? null,
        to_addresses: (m.toRecipients ?? []).map((r) => r.emailAddress?.address).filter(Boolean), cc_addresses: (m.ccRecipients ?? []).map((r) => r.emailAddress?.address).filter(Boolean),
        body_text: body.slice(0, 100000), in_reply_to: h("in-reply-to"), references: h("references"), auto_submitted: h("auto-submitted"), precedence: h("precedence"),
        attachments: m.hasAttachments ? [{ hinweis: "Anhänge im Postfach vorhanden" }] : [],
      };
    }),
  };
}

export async function markRead(t: string, id: string) {
  await fetch(`${GRAPH}/users/${mailbox()}/messages/${encodeURIComponent(id)}`, { method: "PATCH", headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" }, body: JSON.stringify({ isRead: true }), cache: "no-store" });
}

/** Sendet eine Antwort als Text-E-Mail. Interne Notizen gelangen nie hierher (nur ticket_messages mit Kanal E-Mail). */
export async function sendMail(t: string, m: { to: string[]; subject: string; body: string; inReplyTo?: string | null }) {
  const headers = m.inReplyTo ? [{ name: "X-Arca-In-Reply-To", value: m.inReplyTo }] : undefined;
  const res = await fetch(`${GRAPH}/users/${mailbox()}/sendMail`, {
    method: "POST",
    headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
    body: JSON.stringify({ message: { subject: m.subject, body: { contentType: "Text", content: m.body }, toRecipients: m.to.map((a) => ({ emailAddress: { address: a } })), internetMessageHeaders: headers }, saveToSentItems: true }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Versand fehlgeschlagen (${res.status})`);
}
