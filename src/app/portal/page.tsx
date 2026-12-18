import Link from "next/link";
import { Plus } from "lucide-react";
import { portalContext, portalTickets } from "@/lib/data/portal";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PortalTicketTable } from "@/components/portal/ticket-list";
import { OPEN_STATUSES } from "@/lib/labels";

export const metadata = { title: "Übersicht" };

export default async function PortalHome() {
  const [ctx, tickets] = await Promise.all([portalContext(), portalTickets()]);
  const open = tickets.filter((t) => OPEN_STATUSES.includes(t.status));
  const waiting = tickets.filter((t) => t.status === "warten_kunde");
  const solved = tickets.filter((t) => t.status === "geloest");
  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-xl font-semibold">Guten Tag {ctx?.user_name?.split(" ")[0]}</h1><p className="text-sm text-muted">{ctx?.customer_name} · Kundennummer {ctx?.customer_number}</p></div>
        <Button asChild variant="primary"><Link href="/portal/tickets/neu"><Plus /> Neues Ticket</Link></Button>
      </div>
      <div className="mb-6 grid grid-cols-3 gap-2 sm:gap-4">
        {[["Offene Tickets", open.length, "/portal/tickets"], ["Warten auf Ihre Antwort", waiting.length, "/portal/tickets?status=warten_kunde"], ["Gelöst, zur Bestätigung", solved.length, "/portal/tickets?status=geloest"]].map(([l, n, href]) => (
          <Link key={l as string} href={href as string}><Card className="h-full hover:border-border-strong"><CardBody className="p-3 sm:p-4"><p className="text-xs leading-4 text-subtle">{l}</p><p className="mt-1 text-2xl font-semibold tabular">{n}</p></CardBody></Card></Link>
        ))}
      </div>
      <Card className="overflow-hidden">
        <CardHeader title={ctx?.is_company_admin ? "Aktuelle Tickets Ihrer Firma" : "Ihre aktuellen Tickets"} actions={<Link href="/portal/tickets" className="text-sm text-muted hover:text-fg">Alle anzeigen</Link>} />
        <PortalTicketTable tickets={tickets.slice(0, 8)} showContact={!!ctx?.is_company_admin} />
      </Card>
    </>
  );
}
