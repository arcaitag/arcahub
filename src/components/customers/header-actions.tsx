"use client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MoreHorizontal, Archive, ArchiveRestore, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { useShell } from "@/components/app/shell-context";
import { NewTicketButton } from "@/components/tickets/new-ticket-button";
import { archiveCustomer } from "@/lib/actions/customers";

export function CustomerHeaderActions({ customerId, archived, internal }: { customerId: string; archived: boolean; internal: boolean }) {
  const router = useRouter();
  const { permissions, openTimeEntry } = useShell();
  return (
    <>
      {permissions.has("time.own") && (
        <Button onClick={() => openTimeEntry({ customer_id: customerId })}>
          <Clock /> Zeit erfassen
        </Button>
      )}
      {permissions.has("tickets.edit") && <NewTicketButton defaults={{ customer_id: customerId }} label="Ticket" />}
      {permissions.has("customers.manage") && !internal && (
        <Menu>
          <MenuTrigger asChild>
            <Button size="icon" aria-label="Weitere Aktionen">
              <MoreHorizontal />
            </Button>
          </MenuTrigger>
          <MenuContent>
            <MenuItem
              onSelect={async () => {
                const r = await archiveCustomer(customerId, !archived);
                if (!r.ok) return toast.error(r.error);
                toast.success(archived ? "Kunde wiederhergestellt" : "Kunde archiviert");
                router.refresh();
              }}
            >
              {archived ? <ArchiveRestore /> : <Archive />} {archived ? "Wiederherstellen" : "Archivieren"}
            </MenuItem>
          </MenuContent>
        </Menu>
      )}
    </>
  );
}
