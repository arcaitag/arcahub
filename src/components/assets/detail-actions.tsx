"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, MoreHorizontal, Archive, ArchiveRestore, QrCode, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { ConfirmDialog } from "@/components/ui/confirm";
import { AssetSheet, type AssetInitial } from "@/components/assets/asset-form";
import { NewTicketButton } from "@/components/tickets/new-ticket-button";
import { archiveAsset } from "@/lib/actions/assets";
import { useShell } from "@/components/app/shell-context";

export function AssetActions({ asset, canManage, canTicket, archived }: { asset: AssetInitial & { id: string; customer_id: string; name: string }; canManage: boolean; canTicket: boolean; archived: boolean }) {
  const router = useRouter();
  const { openTimeEntry, permissions } = useShell();
  const [edit, setEdit] = React.useState(false);
  const [confirm, setConfirm] = React.useState(false);
  return (
    <>
      {permissions.has("time.own") && (
        <Button onClick={() => openTimeEntry({ customer_id: asset.customer_id, activity: `${asset.name}: ` })}><Clock /> Zeit erfassen</Button>
      )}
      {canTicket && <NewTicketButton label="Ticket" variant="secondary" defaults={{ customer_id: asset.customer_id, asset_ids: [asset.id] }} />}
      {canManage && <Button variant="primary" onClick={() => setEdit(true)}><Pencil /> Bearbeiten</Button>}
      <Menu>
        <MenuTrigger asChild><Button size="icon" aria-label="Weitere Aktionen"><MoreHorizontal /></Button></MenuTrigger>
        <MenuContent>
          <MenuItem onSelect={() => window.open(`/druck/etiketten?ids=${asset.id}`, "_blank", "noopener")}><QrCode /> Etikett drucken</MenuItem>
          {canManage && (
            <>
              <MenuSeparator />
              {archived ? (
                <MenuItem onSelect={async () => { const r = await archiveAsset(asset.id, false); if (!r.ok) toast.error(r.error); else { toast.success("Wiederhergestellt"); router.refresh(); } }}><ArchiveRestore /> Wiederherstellen</MenuItem>
              ) : (
                <MenuItem destructive onSelect={() => setConfirm(true)}><Archive /> Archivieren</MenuItem>
              )}
            </>
          )}
        </MenuContent>
      </Menu>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`${asset.name} archivieren?`}
        description="Das Gerät bleibt in Tickets und Dokumentation verknüpft, erscheint aber nicht mehr im aktiven Inventar."
        confirmLabel="Archivieren"
        destructive
        onConfirm={async () => { const r = await archiveAsset(asset.id, true); if (!r.ok) toast.error(r.error); else { toast.success("Archiviert"); router.refresh(); } }}
      />
      <AssetSheet open={edit} onOpenChange={setEdit} initial={asset} />
    </>
  );
}
