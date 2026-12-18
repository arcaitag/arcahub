"use client";
import * as React from "react";
import { Pencil, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProjectSheet } from "@/components/projects/project-sheet";
import { NewTicketButton } from "@/components/tickets/new-ticket-button";
import { useShell } from "@/components/app/shell-context";
import type { ProjectRow } from "@/lib/data/projects";

export function ProjectHeaderActions({ project, members, canEdit, canManage, canFinance, canTicket }: { project: ProjectRow; members: string[]; canEdit: boolean; canManage: boolean; canFinance: boolean; canTicket: boolean }) {
  const { openTimeEntry, permissions } = useShell();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      {permissions.has("time.own") && <Button onClick={() => openTimeEntry({ customer_id: project.customer_id, project_id: project.id })}><Clock /> Zeit erfassen</Button>}
      {canTicket && <NewTicketButton label="Ticket" variant="secondary" defaults={{ customer_id: project.customer_id, project_id: project.id }} />}
      {canEdit && <Button variant="primary" onClick={() => setOpen(true)}><Pencil /> Bearbeiten</Button>}
      {open && <ProjectSheet open={open} onOpenChange={setOpen} project={project} members={members} canManage={canManage} canFinance={canFinance} />}
    </>
  );
}
