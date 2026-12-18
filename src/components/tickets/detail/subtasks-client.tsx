"use client";
import * as React from "react";
import { SubtasksPanel } from "@/components/tickets/detail/panels";
import { NewTicketSheet } from "@/components/tickets/new-ticket-sheet";

export function SubtasksClient({ ticket, subtasks, canEdit }: { ticket: { id: string; customer_id: string; project_id: string | null }; subtasks: { id: string; number: number; subject: string; status: string }[]; canEdit: boolean }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <SubtasksPanel subtasks={subtasks} onNew={() => setOpen(true)} canEdit={canEdit} />
      <NewTicketSheet open={open} onOpenChange={setOpen} defaults={{ customer_id: ticket.customer_id, parent_id: ticket.id, project_id: ticket.project_id ?? undefined }} />
    </>
  );
}
