"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Paperclip, Send, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { portalCreateTicket, portalRate, portalReopen, portalReply } from "@/lib/actions/portal";
import { cn } from "@/lib/utils";

function FilePick({ files, setFiles }: { files: File[]; setFiles: (f: File[]) => void }) {
  const ref = React.useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input ref={ref} type="file" multiple hidden onChange={(e) => { setFiles([...files, ...Array.from(e.target.files ?? [])].slice(0, 10)); e.target.value = ""; }} />
      <Button type="button" size="sm" variant="ghost" onClick={() => ref.current?.click()}><Paperclip /> Datei anhängen</Button>
      {files.map((f, i) => <span key={i} className="rounded bg-surface-3 px-2 py-0.5 text-xs">{f.name} <button type="button" className="ml-1 text-subtle hover:text-fg" aria-label="Entfernen" onClick={() => setFiles(files.filter((_, j) => j !== i))}>×</button></span>)}
      <span className="text-xs text-subtle">max. 25 MB, keine Passwörter senden</span>
    </div>
  );
}

export function NewTicketForm({ categories }: { categories: { id: string; name: string }[] }) {
  const router = useRouter();
  const [files, setFiles] = React.useState<File[]>([]);
  const [busy, setBusy] = React.useState(false);
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      files.forEach((f) => fd.append("files", f));
      setBusy(true);
      const r = await portalCreateTicket(fd);
      setBusy(false);
      if (!r.ok) return toast.error(r.error);
      if (r.message) toast.warning(r.message); else toast.success(`Ticket ARCA-${r.id} erstellt`);
      router.push(`/portal/tickets/${r.id}`);
    }}>
      <Field label="Betreff"><Input name="subject" required minLength={3} maxLength={300} placeholder="Kurze Zusammenfassung" /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Dringlichkeit" hint="Für kritische Ausfälle rufen Sie uns bitte an."><Select name="priority" defaultValue="normal"><option value="tief">Tief</option><option value="normal">Normal</option><option value="hoch">Hoch</option></Select></Field>
        <Field label="Kategorie"><Select name="category" defaultValue=""><option value="">Weiss nicht</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
      </div>
      <Field label="Beschreibung"><Textarea name="description" rows={8} required minLength={5} placeholder="Was ist passiert? Seit wann? Welche Geräte oder Personen sind betroffen?" /></Field>
      <FilePick files={files} setFiles={setFiles} />
      <div className="flex justify-end"><Button type="submit" variant="primary" disabled={busy}><Send /> Ticket senden</Button></div>
    </form>
  );
}

export function ReplyForm({ number, closed }: { number: number; closed: boolean }) {
  const router = useRouter();
  const [body, setBody] = React.useState("");
  const [files, setFiles] = React.useState<File[]>([]);
  const [busy, setBusy] = React.useState(false);
  if (closed) return null;
  return (
    <form className="space-y-2" onSubmit={async (e) => {
      e.preventDefault();
      const fd = new FormData(); fd.set("body", body); files.forEach((f) => fd.append("files", f));
      setBusy(true); const r = await portalReply(number, fd); setBusy(false);
      if (!r.ok) return toast.error(r.error);
      setBody(""); setFiles([]); toast.success("Nachricht gesendet"); router.refresh();
    }}>
      <Textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Antwort an den Support" />
      <div className="flex items-center justify-between gap-2"><FilePick files={files} setFiles={setFiles} /><Button type="submit" variant="primary" disabled={busy || (!body.trim() && !files.length)}><Send /> Senden</Button></div>
    </form>
  );
}

export function SolvedActions({ number, rating }: { number: number; rating: number | null }) {
  const router = useRouter();
  const [stars, setStars] = React.useState(rating ?? 0);
  const [comment, setComment] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [reopen, setReopen] = React.useState(false);
  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1 text-sm font-medium">{rating ? "Ihre Bewertung" : "Wie zufrieden sind Sie mit der Lösung?"}</p>
        <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={`${n} Sterne`} onClick={() => setStars(n)}><Star className={cn("size-5", n <= stars ? "fill-[var(--tone-amber-dot)] text-[var(--tone-amber-dot)]" : "text-border-strong")} /></button>)}</div>
        {stars > 0 && stars !== rating && <div className="mt-2 flex gap-2"><Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Kommentar (optional)" /><Button onClick={async () => { const r = await portalRate(number, stars, comment); if (!r.ok) return toast.error(r.error); toast.success("Danke für Ihre Bewertung"); router.refresh(); }}>Bewerten</Button></div>}
      </div>
      {reopen ? (
        <div className="space-y-2"><Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Was funktioniert noch nicht?" /><div className="flex gap-2"><Button variant="primary" onClick={async () => { const r = await portalReopen(number, reason); if (!r.ok) return toast.error(r.error); toast.success("Ticket wieder eröffnet"); router.refresh(); }}>Wieder eröffnen</Button><Button variant="ghost" onClick={() => setReopen(false)}>Abbrechen</Button></div></div>
      ) : <Button variant="secondary" onClick={() => setReopen(true)}>Problem besteht weiterhin</Button>}
    </div>
  );
}
