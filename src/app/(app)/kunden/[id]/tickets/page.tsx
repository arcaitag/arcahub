import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { listTickets } from "@/lib/data/tickets";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { TicketTable } from "@/components/tickets/ticket-table";
import { cn } from "@/lib/utils";

export const metadata = { title: "Tickets" };

export default async function CustomerTickets({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ status?: string }> }) {
  const s = await requireStaff("tickets.view");
  const { id } = await params;
  const st = (await searchParams).status ?? "offen";
  const supabase = await createClient();
  const [list, staff] = await Promise.all([listTickets(s.id, { kunde: id, status: st }, { all: true }), supabase.rpc("staff_directory")]);
  const opts = ((staff.data ?? []) as { id: string; full_name: string }[]).map((x) => ({ value: x.id, label: x.full_name }));
  return (
    <Card className="overflow-hidden">
      <div className="flex gap-1 border-b border-border p-2">
        {[
          { v: "offen", l: "Offen" },
          { v: "erledigt", l: "Erledigt" },
          { v: "alle", l: "Alle" },
        ].map((o) => (
          <Link key={o.v} href={`/kunden/${id}/tickets${o.v === "offen" ? "" : `?status=${o.v}`}`} className={cn("rounded-md px-2.5 py-1 text-sm", st === o.v ? "bg-surface-3 font-medium" : "text-muted hover:text-fg")}>
            {o.l}
          </Link>
        ))}
        <span className="ml-auto self-center pr-2 text-xs text-subtle">{list.total} Tickets</span>
      </div>
      <TicketTable rows={list.items} canEdit={s.permissions.has("tickets.edit")} staff={opts} />
    </Card>
  );
}
