import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { TICKET_STATUS, PRIORITY } from "@/lib/labels";
import { fmtDate, fmtRelative } from "@/lib/format";
import type { PortalTicket } from "@/lib/data/portal";

export function PortalTicketTable({ tickets, showContact }: { tickets: PortalTicket[]; showContact: boolean }) {
  return (
    <>
    <ul className="divide-y divide-border md:hidden">
      {tickets.map((t) => (
        <li key={t.id}>
          <Link href={`/portal/tickets/${t.number}`} className="block space-y-1 px-4 py-3 active:bg-surface-2">
            <div className="flex items-center justify-between gap-2 text-xs text-subtle"><span className="font-mono">ARCA-{t.number}</span><span>{fmtRelative(t.updated_at)}</span></div>
            <p className="text-sm font-medium">{t.subject}</p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <Badge tone={TICKET_STATUS[t.status]?.tone} dot>{TICKET_STATUS[t.status]?.label}</Badge>
              {t.priority === "hoch" || t.priority === "kritisch" ? <Badge tone={PRIORITY[t.priority].tone}>{PRIORITY[t.priority].label}</Badge> : null}
              {showContact && t.contact_name && <span>{t.contact_name}</span>}
            </div>
          </Link>
        </li>
      ))}
      {!tickets.length && <li className="px-4 py-10 text-center text-sm text-subtle">Keine Tickets</li>}
    </ul>
    <div className="hidden overflow-x-auto md:block"><table className="w-full text-sm">
      <thead className="bg-surface-2 text-left text-xs text-subtle"><tr><th className="px-4 py-2 font-medium">Ticket</th><th className="px-4 py-2 font-medium">Betreff</th>{showContact && <th className="px-4 py-2 font-medium">Gemeldet von</th>}<th className="px-4 py-2 font-medium">Status</th><th className="px-4 py-2 font-medium">Erstellt</th><th className="px-4 py-2 font-medium">Aktualisiert</th></tr></thead>
      <tbody className="divide-y divide-border">
        {tickets.map((t) => (
          <tr key={t.id} className="hover:bg-surface-2">
            <td className="px-4 py-2.5"><Link href={`/portal/tickets/${t.number}`} className="font-mono text-xs font-medium hover:text-brand">ARCA-{t.number}</Link></td>
            <td className="px-4 py-2.5"><Link href={`/portal/tickets/${t.number}`} className="hover:text-brand">{t.subject}</Link>{t.priority === "hoch" || t.priority === "kritisch" ? <Badge tone={PRIORITY[t.priority].tone} className="ml-2">{PRIORITY[t.priority].label}</Badge> : null}</td>
            {showContact && <td className="px-4 py-2.5 text-muted">{t.contact_name ?? "–"}</td>}
            <td className="px-4 py-2.5"><Badge tone={TICKET_STATUS[t.status]?.tone} dot>{TICKET_STATUS[t.status]?.label}</Badge></td>
            <td className="px-4 py-2.5 text-muted">{fmtDate(t.created_at)}</td>
            <td className="px-4 py-2.5 text-muted">{fmtRelative(t.updated_at)}</td>
          </tr>
        ))}
        {!tickets.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-subtle">Keine Tickets</td></tr>}
      </tbody>
    </table></div>
    </>
  );
}
