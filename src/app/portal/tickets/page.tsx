import Link from "next/link";
import { Plus } from "lucide-react";
import { portalContext, portalTickets } from "@/lib/data/portal";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PortalTicketTable } from "@/components/portal/ticket-list";
import { OPEN_STATUSES, TICKET_STATUS } from "@/lib/labels";
import { cn } from "@/lib/utils";

export const metadata = { title: "Tickets" };

export default async function PortalTickets({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const sp = await searchParams;
  const [ctx, all] = await Promise.all([portalContext(), portalTickets()]);
  const f = sp.status ?? "offen";
  let rows = f === "offen" ? all.filter((t) => OPEN_STATUSES.includes(t.status)) : f === "alle" ? all : all.filter((t) => t.status === f);
  if (sp.q) { const q = sp.q.toLowerCase(); rows = rows.filter((t) => t.subject.toLowerCase().includes(q) || String(t.number).includes(q)); }
  const tabs = [["offen", "Offen"], ["warten_kunde", TICKET_STATUS.warten_kunde.label], ["geloest", "Gelöst"], ["abgeschlossen", "Abgeschlossen"], ["alle", "Alle"]];
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">Tickets</h1>
        <form className="order-last w-full sm:order-none sm:ml-auto sm:w-auto"><input type="hidden" name="status" value={f} /><input name="q" defaultValue={sp.q} placeholder="Suchen" className="h-8 w-full rounded-md sm:w-56 border border-border bg-surface px-2.5 text-sm" /></form>
        <Button asChild variant="primary" className="ml-auto sm:ml-0"><Link href="/portal/tickets/neu"><Plus /> Neues Ticket</Link></Button>
      </div>
      <div className="-mx-1 mb-3 flex gap-1 overflow-x-auto px-1">{tabs.map(([v, l]) => <Link key={v} href={`/portal/tickets?status=${v}`} className={cn("whitespace-nowrap rounded-md px-2.5 py-1 text-sm", f === v ? "bg-surface-3 font-medium" : "text-muted hover:text-fg")}>{l}</Link>)}</div>
      <Card className="overflow-hidden"><PortalTicketTable tickets={rows} showContact={!!ctx?.is_company_admin} /></Card>
    </>
  );
}
