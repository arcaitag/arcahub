"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Play, UserCheck, MoreHorizontal, Copy, Merge, GitBranch, BookOpen, Archive, ArchiveRestore, Clock, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Modal } from "@/components/ui/sheet";
import { Input, Field } from "@/components/ui/input";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { useShell } from "@/components/app/shell-context";
import { startTimer } from "@/lib/actions/shell";
import { archiveTicket, createKbFromTicket, duplicateTicket, mergeTicket, takeTicket } from "@/lib/actions/tickets";
import { lookupKbFolders } from "@/lib/actions/lookups";
import { NewTicketSheet } from "@/components/tickets/new-ticket-sheet";

export function TicketHeaderActions({
  t, canEdit, canArchive, canKb, meId, timerRunningHere,
}: {
  t: { id: string; number: number; subject: string; customer_id: string; assignee_id: string | null; archived_at: string | null; project_id: string | null };
  canEdit: boolean; canArchive: boolean; canKb: boolean; meId: string; timerRunningHere: boolean;
}) {
  const router = useRouter();
  const { openTimeEntry, permissions } = useShell();
  const [mergeOpen, setMergeOpen] = React.useState(false);
  const [target, setTarget] = React.useState("");
  const [kbOpen, setKbOpen] = React.useState(false);
  const [folders, setFolders] = React.useState<ComboOption[]>([]);
  const [folder, setFolder] = React.useState<string | null>(null);
  const [subOpen, setSubOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (kbOpen) lookupKbFolders().then(setFolders);
  }, [kbOpen]);

  const act = async (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) => {
    setBusy(true);
    const r = await fn();
    setBusy(false);
    if (!r.ok) toast.error((r as { error: string }).error);
    else {
      toast.success(ok);
      router.refresh();
    }
    return r;
  };

  return (
    <>
      {canEdit && t.assignee_id !== meId && (
        <Button onClick={() => act(() => takeTicket(t.id), "Ticket übernommen")} disabled={busy}>
          <UserCheck /> Übernehmen
        </Button>
      )}
      {permissions.has("time.own") && (
        <Button
          onClick={async () => {
            if (timerRunningHere) return toast.info("Die Stoppuhr läuft bereits für dieses Ticket");
            await startTimer({ ticket_id: t.id, customer_id: t.customer_id, activity: null });
            toast.success("Stoppuhr gestartet");
            router.refresh();
          }}
        >
          <Play /> Stoppuhr
        </Button>
      )}
      {permissions.has("time.own") && (
        <Button variant="primary" onClick={() => openTimeEntry({ customer_id: t.customer_id, ticket_id: t.id, project_id: t.project_id })}>
          <Clock /> Zeit erfassen
        </Button>
      )}
      {(canEdit || canArchive || canKb) && (
        <Menu>
          <MenuTrigger asChild>
            <Button size="icon" aria-label="Weitere Aktionen">
              <MoreHorizontal />
            </Button>
          </MenuTrigger>
          <MenuContent className="w-56">
            {canEdit && (
              <>
                <MenuItem onSelect={() => setSubOpen(true)}>
                  <GitBranch /> Unteraufgabe erstellen
                </MenuItem>
                <MenuItem
                  onSelect={async () => {
                    const r = await duplicateTicket(t.id);
                    if (!r.ok) return toast.error(r.error);
                    toast.success(`Kopie ARCA-${r.data!.number} erstellt`);
                    router.push(`/tickets/${r.data!.number}`);
                  }}
                >
                  <Copy /> Duplizieren
                </MenuItem>
                <MenuItem onSelect={() => setMergeOpen(true)}>
                  <Merge /> Zusammenführen …
                </MenuItem>
              </>
            )}
            {canKb && (
              <MenuItem onSelect={() => setKbOpen(true)}>
                <BookOpen /> Wissensartikel erstellen
              </MenuItem>
            )}
            {canArchive && (
              <>
                <MenuSeparator />
                <MenuItem onSelect={() => act(() => archiveTicket(t.id, !t.archived_at), t.archived_at ? "Wiederhergestellt" : "Archiviert")}>
                  {t.archived_at ? <ArchiveRestore /> : <Archive />} {t.archived_at ? "Wiederherstellen" : "Archivieren"}
                </MenuItem>
              </>
            )}
          </MenuContent>
        </Menu>
      )}

      <Modal
        open={mergeOpen}
        onOpenChange={setMergeOpen}
        title={`ARCA-${t.number} zusammenführen`}
        description="Nachrichten, Notizen, Dateien, Checkliste, Geräte und nicht verrechnete Zeiten werden ins Zielticket verschoben. Dieses Ticket wird abgeschlossen."
        footer={
          <>
            <Button variant="ghost" onClick={() => setMergeOpen(false)}>
              Abbrechen
            </Button>
            <Button
              variant="primary"
              disabled={busy || !/^\d+$/.test(target.replace(/^arca-?/i, ""))}
              onClick={async () => {
                setBusy(true);
                const r = await mergeTicket(t.id, Number(target.replace(/^arca-?/i, "")));
                setBusy(false);
                if (!r.ok) return toast.error(r.error);
                toast.success("Tickets zusammengeführt");
                router.push(`/tickets/${r.data!.number}`);
              }}
            >
              {busy && <Loader2 className="animate-spin" />} Zusammenführen
            </Button>
          </>
        }
      >
        <Field label="Zielticket (gleicher Kunde)">
          <Input autoFocus value={target} onChange={(e) => setTarget(e.target.value)} placeholder="z. B. ARCA-1012" />
        </Field>
      </Modal>

      <Modal
        open={kbOpen}
        onOpenChange={setKbOpen}
        title="Wissensartikel aus Ticket"
        description="Es wird ein Entwurf mit Problem und Lösung erstellt. Kundendaten bitte vor der Veröffentlichung entfernen."
        footer={
          <>
            <Button variant="ghost" onClick={() => setKbOpen(false)}>
              Abbrechen
            </Button>
            <Button
              variant="primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const r = await createKbFromTicket(t.id, folder);
                setBusy(false);
                if (!r.ok) return toast.error(r.error);
                toast.success("Entwurf erstellt");
                router.push(`/wissen/${r.data!.id}`);
              }}
            >
              Entwurf erstellen
            </Button>
          </>
        }
      >
        <Field label="Ordner">
          <Combo options={folders} value={folder} onChange={setFolder} placeholder="Ohne Ordner" />
        </Field>
      </Modal>

      <NewTicketSheet open={subOpen} onOpenChange={setSubOpen} defaults={{ customer_id: t.customer_id, parent_id: t.id, project_id: t.project_id ?? undefined }} />
    </>
  );
}
