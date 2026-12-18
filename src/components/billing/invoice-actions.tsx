"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Ban, BookCheck, CheckCircle2, Download, FileSpreadsheet, MoreHorizontal, Plus, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/sheet";
import { ConfirmDialog } from "@/components/ui/confirm";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/input";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { addCorrection, releaseInvoice, removeLine, setInvoiceStatus, updateInvoiceNotes } from "@/lib/actions/billing";
import type { ActionResult } from "@/lib/actions/util";

function useRun() {
  const router = useRouter();
  return async (p: Promise<ActionResult>, ok: string) => {
    const r = await p;
    if (!r.ok) { toast.error(r.error); return false; }
    toast.success(ok);
    router.refresh();
    return true;
  };
}

export function InvoiceActions({ id, status }: { id: string; status: string }) {
  const run = useRun();
  const [confirm, setConfirm] = React.useState<null | "verbuchen" | "storno">(null);
  const [corr, setCorr] = React.useState(false);
  const open = status === "entwurf" || status === "freigegeben";
  return (
    <>
      <Menu>
        <MenuTrigger asChild><Button variant="secondary"><Download /> Export</Button></MenuTrigger>
        <MenuContent>
          <MenuLabel>PDF im Arca-Layout</MenuLabel>
          <MenuItem asChild><a href={`/api/verrechnung/${id}/pdf`}><Download /> Mit Beträgen</a></MenuItem>
          <MenuItem asChild><a href={`/api/verrechnung/${id}/pdf?betraege=nein`}><Download /> Ohne Beträge (Zeitrapport)</a></MenuItem>
          <MenuSeparator />
          <MenuLabel>Excel</MenuLabel>
          <MenuItem asChild><a href={`/api/verrechnung/${id}/xlsx`}><FileSpreadsheet /> Mit Beträgen</a></MenuItem>
          <MenuItem asChild><a href={`/api/verrechnung/${id}/xlsx?betraege=nein`}><FileSpreadsheet /> Ohne Beträge</a></MenuItem>
        </MenuContent>
      </Menu>
      {status === "entwurf" && <Button variant="primary" onClick={() => run(setInvoiceStatus(id, "freigegeben"), "Rapport freigegeben")}><CheckCircle2 /> Freigeben</Button>}
      {status === "freigegeben" && <Button variant="primary" onClick={() => setConfirm("verbuchen")}><BookCheck /> Als verrechnet verbuchen</Button>}
      {status !== "storniert" && (
        <Menu>
          <MenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Weitere Aktionen"><MoreHorizontal /></Button></MenuTrigger>
          <MenuContent>
            <MenuItem onSelect={() => setCorr(true)}><Plus /> Korrektur erfassen</MenuItem>
            {status === "freigegeben" && <MenuItem onSelect={() => run(setInvoiceStatus(id, "entwurf"), "Zurück in Entwurf")}><Undo2 /> Zurück in Entwurf</MenuItem>}
            {open && <><MenuSeparator /><MenuItem destructive onSelect={() => setConfirm("storno")}><Ban /> Stornieren</MenuItem></>}
          </MenuContent>
        </Menu>
      )}
      <ConfirmDialog open={confirm === "verbuchen"} onOpenChange={(o) => !o && setConfirm(null)} title="Rapport verbuchen?" confirmLabel="Verbuchen"
        description="Alle enthaltenen Zeiteinträge werden als verrechnet markiert und können danach nicht mehr bearbeitet werden. Änderungen sind nur noch über Korrekturen möglich."
        onConfirm={() => run(setInvoiceStatus(id, "verrechnet"), "Rapport verbucht")} />
      <ConfirmDialog open={confirm === "storno"} onOpenChange={(o) => !o && setConfirm(null)} title="Rapport stornieren?" confirmLabel="Stornieren" destructive
        description="Die Zeiteinträge werden wieder freigegeben und können in einem neuen Rapport verrechnet werden. Der Rapport bleibt als storniert in der Historie."
        onConfirm={() => run(setInvoiceStatus(id, "storniert"), "Rapport storniert")} />
      <CorrectionModal id={id} open={corr} onOpenChange={setCorr} />
    </>
  );
}

function CorrectionModal({ id, open, onOpenChange }: { id: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const run = useRun();
  const [reason, setReason] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Korrektur erfassen" description="Gutschriften als negativen Betrag erfassen. Jede Korrektur wird mit Begründung protokolliert."
      footer={<><Button variant="ghost" onClick={() => onOpenChange(false)}>Abbrechen</Button><Button variant="primary" disabled={busy || reason.trim().length < 3 || !amount} onClick={async () => {
        setBusy(true);
        const ok = await run(addCorrection(id, reason, amount), "Korrektur erfasst");
        setBusy(false);
        if (ok) { setReason(""); setAmount(""); onOpenChange(false); }
      }}>Speichern</Button></>}>
      <div className="space-y-4">
        <Field label="Begründung"><Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="z. B. Kulanz Anfahrt" /></Field>
        <Field label="Betrag CHF exkl. MWST" hint="Negativ für Gutschrift, z. B. -145.00"><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

export function RemoveLineButton({ invoiceId, lineId }: { invoiceId: string; lineId: string }) {
  const run = useRun();
  return (
    <ConfirmDialog title="Position entfernen?" confirmLabel="Entfernen" destructive description="Der Zeiteintrag wird wieder als offen markiert und kann später verrechnet werden."
      trigger={<Button variant="ghost" size="icon-sm" aria-label="Position entfernen"><X /></Button>}
      onConfirm={() => run(removeLine(invoiceId, lineId), "Position entfernt")} />
  );
}

export function ReleasePanel({ id, released, withAmounts, canRelease }: { id: string; released: boolean; withAmounts: boolean; canRelease: boolean }) {
  const run = useRun();
  const [amounts, setAmounts] = React.useState(withAmounts);
  if (!canRelease) return <p className="text-sm text-subtle">Erst nach der Freigabe kann der Rapport im Kundenportal bereitgestellt werden.</p>;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">{released ? `Im Kundenportal sichtbar, ${withAmounts ? "mit" : "ohne"} Beträge.` : "Nicht im Kundenportal sichtbar."}</p>
      <Checkbox label="Beträge für Kunden anzeigen" checked={amounts} onChange={(e) => setAmounts(e.target.checked)} />
      <div className="flex gap-2">
        <Button size="sm" variant={released ? "secondary" : "primary"} onClick={() => run(releaseInvoice(id, true, amounts), released ? "Freigabe aktualisiert" : "Im Portal bereitgestellt")}>{released ? "Aktualisieren" : "Im Portal bereitstellen"}</Button>
        {released && <Button size="sm" variant="ghost" onClick={() => run(releaseInvoice(id, false, false), "Aus Portal entfernt")}>Entfernen</Button>}
      </div>
    </div>
  );
}

export function NotesEditor({ id, notes, editable }: { id: string; notes: string; editable: boolean }) {
  const run = useRun();
  const [v, setV] = React.useState(notes);
  if (!editable) return <p className="whitespace-pre-wrap text-sm text-muted">{notes || "Keine Bemerkungen"}</p>;
  return (
    <div className="space-y-2">
      <Textarea rows={4} maxLength={2000} value={v} onChange={(e) => setV(e.target.value)} placeholder="Erscheint auf dem Rapport für den Kunden" />
      <Button size="sm" variant="secondary" disabled={v === notes} onClick={() => run(updateInvoiceNotes(id, v), "Bemerkung gespeichert")}>Speichern</Button>
    </div>
  );
}
