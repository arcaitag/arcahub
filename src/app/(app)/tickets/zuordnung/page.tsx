import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { InboxItem, SimulateEmailButton } from "@/components/tickets/inbox";
import { fmtDateTime } from "@/lib/format";
import { graphConfigured } from "@/lib/env";
import Link from "next/link";

export const metadata = { title: "E-Mail-Eingang" };

const STATUS: Record<string, { label: string; tone: "gray" | "green" | "amber" | "red" | "blue" }> = {
  verarbeitet: { label: "Verarbeitet", tone: "green" }, zuordnung_offen: { label: "Zuordnung offen", tone: "amber" }, ignoriert: { label: "Ignoriert", tone: "gray" },
  fehler: { label: "Fehler", tone: "red" }, gesendet: { label: "Gesendet", tone: "green" }, ausstehend: { label: "Ausstehend", tone: "blue" }, deaktiviert: { label: "Nicht gesendet (inaktiv)", tone: "gray" },
  neu: { label: "Neu", tone: "blue" },
};

export default async function InboxPage() {
  await requireStaff("tickets.edit");
  const supabase = await createClient();
  const [open, recent, integ] = await Promise.all([
    supabase.from("email_messages").select("id, from_address, from_name, subject, body_text, received_at, status_reason").eq("status", "zuordnung_offen").order("received_at", { ascending: false }),
    supabase.from("email_messages").select("id, direction, from_address, to_addresses, subject, received_at, status, status_reason, tickets(number)").neq("status", "zuordnung_offen").order("created_at", { ascending: false }).limit(40),
    supabase.from("integrations").select("enabled").eq("key", "microsoft_graph_mail").maybeSingle(),
  ]);
  const active = !!integ.data?.enabled && graphConfigured();

  return (
    <>
      <PageHeader
        crumbs={[{ href: "/tickets", label: "Tickets" }, { label: "E-Mail-Eingang" }]}
        title="E-Mail-Eingang"
        description="Eingehende E-Mails an support@arca-it.ch, die keinem Kunden zugeordnet werden konnten"
        actions={<SimulateEmailButton />}
      />
      {!active && (
        <Notice tone="amber" className="mb-5" title="Die Microsoft-365-Anbindung ist noch nicht aktiv">
          Echte E-Mails werden erst nach Ihrer Freigabe und der Einrichtung der Graph-Zugangsdaten abgerufen und versendet. Bis dahin lässt sich der komplette Ablauf mit «E-Mail simulieren» testen: Zuordnung über Absender und Domäne, Threading, Erkennung von Abwesenheitsnotizen und Schleifen.
        </Notice>
      )}
      <Card className="mb-5">
        <CardHeader title="Zuordnung offen" description="Unbekannte Absender. Ticket für einen Kunden erstellen, einem bestehenden Ticket anhängen oder ignorieren." />
        {(open.data ?? []).length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-subtle">Keine offenen E-Mails</p>
        ) : (
          <ul className="divide-y divide-border">
            {(open.data ?? []).map((m) => (
              <InboxItem key={m.id} m={m} />
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <CardHeader title="Verlauf" description="Die letzten 40 ein- und ausgehenden E-Mails" />
        <Table>
          <THead>
            <TR>
              <TH className="w-36">Zeit</TH>
              <TH className="w-24">Richtung</TH>
              <TH>Betreff</TH>
              <TH className="hidden md:table-cell">Absender / Empfänger</TH>
              <TH>Status</TH>
              <TH className="w-28">Ticket</TH>
            </TR>
          </THead>
          <TBody>
            {(recent.data ?? []).length === 0 && (
              <TR>
                <TD colSpan={6} className="py-8 text-center text-subtle">
                  Noch keine E-Mails
                </TD>
              </TR>
            )}
            {((recent.data ?? []) as unknown as { id: string; direction: string; from_address: string; to_addresses: string[]; subject: string; received_at: string; status: string; status_reason: string | null; tickets: { number: number } | null }[]).map((m) => (
              <TR key={m.id}>
                <TD className="whitespace-nowrap text-xs text-subtle">{fmtDateTime(m.received_at)}</TD>
                <TD className="text-xs">{m.direction === "inbound" ? "Eingang" : "Ausgang"}</TD>
                <TD className="max-w-0">
                  <p className="truncate">{m.subject || "(kein Betreff)"}</p>
                  {m.status_reason && <p className="truncate text-xs text-subtle">{m.status_reason}</p>}
                </TD>
                <TD className="hidden max-w-[220px] truncate text-muted md:table-cell">{m.direction === "inbound" ? m.from_address : m.to_addresses.join(", ")}</TD>
                <TD>
                  <Badge tone={STATUS[m.status]?.tone ?? "gray"}>{STATUS[m.status]?.label ?? m.status}</Badge>
                </TD>
                <TD>
                  {m.tickets ? (
                    <Link href={`/tickets/${m.tickets.number}`} className="tabular hover:text-brand">
                      ARCA-{m.tickets.number}
                    </Link>
                  ) : (
                    "–"
                  )}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
