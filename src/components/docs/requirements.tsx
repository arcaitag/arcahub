"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2, MoreHorizontal, Link2, Ban, RotateCcw } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { Progress } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/sheet";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { addRequirement, deleteRequirement, setRequirement } from "@/lib/actions/docs";
import { REQUIREMENT_STATUS } from "@/lib/labels";

export type Req = { id: string; label: string; status: string; document_id: string | null; document_title: string | null; review_interval_days: number };

export function RequirementsPanel({ customerId, reqs, docOptions, canEdit }: { customerId: string; reqs: Req[]; docOptions: ComboOption[]; canEdit: boolean }) {
  const router = useRouter();
  const [assign, setAssign] = React.useState<Req | null>(null);
  const [docId, setDocId] = React.useState<string | null>(null);
  const [interval, setInterval] = React.useState("365");
  const [label, setLabel] = React.useState("");
  const relevant = reqs.filter((r) => r.status !== "nicht_relevant");
  const pct = relevant.length ? Math.round((relevant.filter((r) => r.status === "vollstaendig").length / relevant.length) * 100) : null;

  const run = async (p: Promise<{ ok: boolean; error?: string }>, ok?: string) => {
    const r = await p;
    if (!r.ok) return toast.error((r as { error: string }).error), false;
    if (ok) toast.success(ok);
    router.refresh();
    return true;
  };

  return (
    <Card>
      <CardHeader title="Vollständigkeit" description={pct === null ? "Keine Pflichtdokumente definiert" : `${pct} % der Pflichtdokumente vollständig`} />
      {pct !== null && <div className="px-4 pb-3"><Progress value={pct} tone={pct >= 80 ? "green" : pct >= 50 ? "amber" : "brand"} /></div>}
      <ul className="divide-y divide-border border-t border-border">
        {reqs.map((r) => (
          <li key={r.id} className="group flex items-center gap-2 px-4 py-2 text-sm">
            <span className="size-1.5 shrink-0 rounded-full" style={{ background: `var(--tone-${REQUIREMENT_STATUS[r.status]?.tone ?? "gray"}-dot)` }} />
            <div className="min-w-0 flex-1">
              {r.document_id ? (
                <Link href={`/dokumentation/${r.document_id}`} className="block truncate hover:text-brand">{r.label}</Link>
              ) : (
                <span className={r.status === "nicht_relevant" ? "block truncate text-subtle line-through" : "block truncate"}>{r.label}</span>
              )}
              <span className="block truncate text-xs text-subtle">{REQUIREMENT_STATUS[r.status]?.label}{r.document_title && r.document_title !== r.label ? ` · ${r.document_title}` : ""}</span>
            </div>
            {canEdit && (
              <Menu>
                <MenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={`Aktionen für ${r.label}`} className="opacity-60 group-hover:opacity-100"><MoreHorizontal /></Button>
                </MenuTrigger>
                <MenuContent>
                  <MenuItem onSelect={() => { setAssign(r); setDocId(r.document_id); setInterval(String(r.review_interval_days)); }}><Link2 /> Dokument zuordnen</MenuItem>
                  {r.status === "nicht_relevant" ? (
                    <MenuItem onSelect={() => run(setRequirement(r.id, { not_applicable: false }))}><RotateCcw /> Wieder relevant</MenuItem>
                  ) : (
                    <MenuItem onSelect={() => run(setRequirement(r.id, { not_applicable: true }), "Als nicht relevant markiert")}><Ban /> Nicht relevant</MenuItem>
                  )}
                  <MenuItem destructive onSelect={() => run(deleteRequirement(r.id), "Vorgabe entfernt")}><Trash2 /> Vorgabe entfernen</MenuItem>
                </MenuContent>
              </Menu>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <form
          className="flex gap-2 border-t border-border p-3"
          onSubmit={async (e) => { e.preventDefault(); if (await run(addRequirement(customerId, label), "Vorgabe hinzugefügt")) setLabel(""); }}
        >
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Neue Vorgabe, z. B. Backup-Konzept" className="h-8" aria-label="Neue Vorgabe" maxLength={200} />
          <Button type="submit" size="sm" disabled={label.trim().length < 2}><Plus /> Hinzufügen</Button>
        </form>
      )}
      <Modal
        open={!!assign}
        onOpenChange={(o) => !o && setAssign(null)}
        title="Dokument zuordnen"
        description={assign?.label}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAssign(null)}>Abbrechen</Button>
            <Button variant="primary" onClick={async () => { if (assign && (await run(setRequirement(assign.id, { document_id: docId, review_interval_days: Number(interval) }), "Gespeichert"))) setAssign(null); }}>Speichern</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Combo options={docOptions} value={docId} onChange={setDocId} placeholder="Dokument wählen" clearable />
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-muted">Überprüfungsintervall (Tage)</span>
            <Input type="number" min={7} max={1095} value={interval} onChange={(e) => setInterval(e.target.value)} className="w-32" />
          </label>
          {assign?.status === "fehlt" && <Badge tone="red">Aktuell fehlt dieses Dokument</Badge>}
        </div>
      </Modal>
    </Card>
  );
}
