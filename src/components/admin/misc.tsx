"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Play, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { ConfirmDialog } from "@/components/ui/confirm";
import { deleteReplyTemplate, runAutomation, saveReplyTemplate, setIntegrationApproval } from "@/lib/actions/admin";

export function IntegrationToggle({ id, name, enabled }: { id: string; name: string; enabled: boolean }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const apply = async (on: boolean) => { const r = await setIntegrationApproval(id, on); if (!r.ok) return toast.error(r.error); toast.success(on ? "Freigegeben" : "Freigabe entzogen"); router.refresh(); };
  return (
    <>
      <Switch checked={enabled} aria-label={`${name} freigeben`} onCheckedChange={(on) => (on ? setOpen(true) : apply(false))} />
      <ConfirmDialog open={open} onOpenChange={setOpen} title={`${name} freigeben?`} confirmLabel="Freigeben"
        description="Mit der Freigabe erlauben Sie, dass diese Integration eingerichtet werden darf. Sie wird erst aktiv, wenn die Zugangsdaten serverseitig hinterlegt und getestet sind. Daten werden bis dahin weder abgerufen noch versendet."
        onConfirm={() => apply(true)} />
    </>
  );
}

type Tpl = { id: string; name: string; body: string; is_internal: boolean };
export function ReplyTemplates({ templates }: { templates: Tpl[] }) {
  const router = useRouter();
  const [edit, setEdit] = React.useState<Tpl | null>(null);
  const [v, setV] = React.useState({ name: "", body: "", is_internal: false });
  const [busy, setBusy] = React.useState(false);
  const open = (t: Tpl | null) => { setEdit(t ?? { id: "", name: "", body: "", is_internal: false }); setV({ name: t?.name ?? "", body: t?.body ?? "", is_internal: t?.is_internal ?? false }); };
  return (
    <>
      <div className="flex justify-end border-b border-border px-4 py-2"><Button size="sm" onClick={() => open(null)}><Plus /> Antwortvorlage</Button></div>
      <ul className="divide-y divide-border">
        {templates.map((t) => (
          <li key={t.id} className="flex items-start gap-3 px-4 py-3">
            <button className="min-w-0 flex-1 text-left" onClick={() => open(t)}>
              <p className="text-sm font-medium hover:text-brand">{t.name}{t.is_internal && <span className="ml-2 text-xs font-normal text-subtle">für interne Notizen</span>}</p>
              <p className="line-clamp-2 whitespace-pre-wrap text-sm text-muted">{t.body}</p>
            </button>
            <ConfirmDialog title="Vorlage löschen?" confirmLabel="Löschen" destructive trigger={<Button size="icon-sm" variant="ghost" aria-label="Löschen"><Trash2 /></Button>}
              onConfirm={async () => { const r = await deleteReplyTemplate(t.id); if (!r.ok) return toast.error(r.error); toast.success("Gelöscht"); router.refresh(); }} />
          </li>
        ))}
        {!templates.length && <li className="px-4 py-8 text-center text-sm text-subtle">Keine Vorlagen</li>}
      </ul>
      <Sheet open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit?.id ? "Vorlage bearbeiten" : "Antwortvorlage anlegen"} description="Platzhalter: {{kunde}}, {{kontakt}}, {{ticket}}, {{mitarbeiter}}"
        footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Abbrechen</Button><Button variant="primary" disabled={busy} onClick={async () => {
          setBusy(true); const r = await saveReplyTemplate(edit?.id || null, v); setBusy(false);
          if (!r.ok) return toast.error(r.error); toast.success("Gespeichert"); setEdit(null); router.refresh();
        }}>Speichern</Button></>}>
        <div className="space-y-4">
          <Field label="Name"><Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
          <Field label="Text"><Textarea rows={12} value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} /></Field>
          <Checkbox label="Nur für interne Notizen (nie an Kunden)" checked={v.is_internal} onChange={(e) => setV({ ...v, is_internal: e.target.checked })} />
        </div>
      </Sheet>
    </>
  );
}

export function RunJobButton({ job }: { job: string }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  return <Button size="sm" variant="secondary" disabled={busy} onClick={async () => { setBusy(true); const r = await runAutomation(job); setBusy(false); if (!r.ok) return toast.error(r.error); toast.success(r.message ?? "Ausgeführt"); router.refresh(); }}><Play /> Jetzt ausführen</Button>;
}
