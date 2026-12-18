import Link from "next/link";
import { Inbox, ChevronLeft, ChevronRight } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { listTickets, ticketFilterOptions, type TicketFilter } from "@/lib/data/tickets";
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TicketToolbar } from "@/components/tickets/toolbar";
import { TicketTable } from "@/components/tickets/ticket-table";
import { TicketKanban } from "@/components/tickets/kanban";
import { NewTicketButton } from "@/components/tickets/new-ticket-button";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Tickets" };

export default async function TicketsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireStaff("tickets.view");
  const sp = await searchParams;
  const kanban = sp.ansicht === "kanban";
  const filter: TicketFilter = { ...sp, status: sp.status ?? (kanban ? "kanban" : "offen") };
  const canEdit = s.permissions.has("tickets.edit");
  const supabase = await createClient();
  const [list, opts, inbox] = await Promise.all([
    listTickets(s.id, filter, { all: kanban }),
    ticketFilterOptions(s.id),
    canEdit ? supabase.from("email_messages").select("id", { count: "exact", head: true }).eq("status", "zuordnung_offen") : Promise.resolve({ count: 0 }),
  ]);
  const pages = Math.max(1, Math.ceil(list.total / list.pageSize));
  const pageHref = (p: number) => {
    const q = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
    q.set("seite", String(p));
    return `/tickets?${q}`;
  };

  return (
    <>
      <PageHeader
        title="Tickets"
        description={`${list.total} ${list.total === 1 ? "Ticket" : "Tickets"} gemäss Filter`}
        actions={
          <>
            {canEdit && (
              <Button asChild variant="secondary">
                <Link href="/tickets/zuordnung">
                  <Inbox /> E-Mail-Eingang
                  {(inbox.count ?? 0) > 0 && <span className="rounded bg-brand px-1.5 text-2xs font-semibold text-white">{inbox.count}</span>}
                </Link>
              </Button>
            )}
            {canEdit && <NewTicketButton autoOpen={sp.neu === "1"} />}
          </>
        }
      />
      <Card className="overflow-hidden">
        <TicketToolbar customers={opts.customers} categories={opts.categories} staff={opts.staff} saved={opts.saved} />
        {kanban ? <TicketKanban rows={list.items} canEdit={canEdit} /> : <TicketTable rows={list.items} canEdit={canEdit} staff={opts.staff} />}
        {!kanban && pages > 1 && (
          <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-sm text-subtle">
            <span>
              Seite {list.page} von {pages}
            </span>
            <div className="flex gap-1">
              <Button asChild size="sm" variant="secondary" aria-disabled={list.page <= 1} className={list.page <= 1 ? "pointer-events-none opacity-50" : ""}>
                <Link href={pageHref(list.page - 1)}>
                  <ChevronLeft /> Zurück
                </Link>
              </Button>
              <Button asChild size="sm" variant="secondary" aria-disabled={list.page >= pages} className={list.page >= pages ? "pointer-events-none opacity-50" : ""}>
                <Link href={pageHref(list.page + 1)}>
                  Weiter <ChevronRight />
                </Link>
              </Button>
            </div>
          </div>
        )}
      </Card>
    </>
  );
}
