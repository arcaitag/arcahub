import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import { portalTicket } from "@/lib/data/portal";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DescList } from "@/components/ui/misc";
import { ReplyForm, SolvedActions } from "@/components/portal/forms";
import { PRIORITY, TICKET_STATUS } from "@/lib/labels";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Ticket" };

export default async function PortalTicketPage({ params }: { params: Promise<{ nummer: string }> }) {
  const n = Number((await params).nummer.replace(/^ARCA-/i, ""));
  const t = await portalTicket(n);
  if (!t) notFound();
  const closed = ["abgeschlossen", "storniert"].includes(t.status);
  const solved = ["geloest", "abgeschlossen"].includes(t.status);
  return (
    <>
      <p className="mb-1 text-sm text-subtle"><Link href="/portal/tickets" className="hover:text-fg">Tickets</Link> › ARCA-{t.number}</p>
      <div className="mb-5 flex flex-wrap items-center gap-3"><h1 className="text-xl font-semibold">{t.subject}</h1><Badge tone={TICKET_STATUS[t.status]?.tone} dot>{TICKET_STATUS[t.status]?.label}</Badge></div>
      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div className="space-y-4">
          {t.description && <Card><CardBody><p className="mb-1 text-xs text-subtle">{t.contact_name ?? "Sie"} · {fmtDateTime(t.created_at)}</p><p className="whitespace-pre-wrap text-sm">{t.description}</p></CardBody></Card>}
          {t.messages.map((m) => (
            <div key={m.id} className={cn("rounded-lg border px-4 py-3", m.direction === "outbound" ? "border-border bg-surface" : "ml-8 border-border bg-surface-3/60")}>
              <p className="mb-1 text-xs text-subtle"><span className="font-medium text-fg">{m.author_name ?? (m.direction === "outbound" ? "Arca-IT Support" : "Sie")}</span>{m.direction === "outbound" && " · Arca-IT"} · {fmtDateTime(m.created_at)}</p>
              <p className="whitespace-pre-wrap text-sm">{m.body}</p>
            </div>
          ))}
          {solved && <Card><CardHeader title="Ticket gelöst" description="Bitte bestätigen Sie die Lösung oder melden Sie, falls das Problem weiterhin besteht." /><CardBody><SolvedActions number={t.number} rating={t.rating} /></CardBody></Card>}
          {!closed && <Card><CardBody><ReplyForm number={t.number} closed={closed} /></CardBody></Card>}
          {closed && <p className="text-sm text-subtle">Dieses Ticket ist abgeschlossen. Für ein neues Anliegen eröffnen Sie bitte ein neues Ticket.</p>}
        </div>
        <div className="space-y-4">
          <Card><CardHeader title="Details" /><CardBody><DescList items={[
            { label: "Nummer", value: `ARCA-${t.number}` },
            { label: "Priorität", value: PRIORITY[t.priority]?.label ?? t.priority },
            { label: "Kategorie", value: t.category ?? "–" },
            { label: "Gemeldet von", value: t.contact_name ?? "–" },
            { label: "Bearbeitet von", value: t.assignee_name ?? "noch nicht zugewiesen" },
            { label: "Erstellt", value: fmtDateTime(t.created_at) },
          ]} /></CardBody></Card>
          {t.files.length > 0 && <Card><CardHeader title="Dateien" /><ul className="divide-y divide-border text-sm">{t.files.map((f) => <li key={f.id}><a href={`/api/dateien/${f.id}?download=1`} className="flex items-center gap-2 px-4 py-2 hover:text-brand"><FileText className="size-4 text-subtle" /><span className="truncate">{f.file_name}</span></a></li>)}</ul></Card>}
        </div>
      </div>
    </>
  );
}
