"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Lock, Mail, Globe, Paperclip, Send, Loader2, FileText, Trash2, ArrowDownLeft, ArrowUpRight, History } from "lucide-react";
import { Avatar } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Textarea, Select, Checkbox } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from "@/components/ui/menu";
import { addInternalNote, deleteInternalNote, replyToCustomer, uploadTicketFiles } from "@/lib/actions/tickets";
import { TICKET_STATUS, PRIORITY } from "@/lib/labels";
import { fmtDateTime, fmtRelative } from "@/lib/format";
import { cn, initials } from "@/lib/utils";

type Msg = { id: string; author_id: string | null; author_name: string | null; author_email: string | null; direction: string; channel: string; body: string; email_status: string | null; created_at: string };
type Note = { id: string; author_id: string | null; body: string; created_at: string };
type Ev = { id: number; actor_id: string | null; event: string; field: string | null; old_value: string | null; new_value: string | null; created_at: string };
type Staff = { id: string; full_name: string; initials: string };
type Tpl = { id: string; name: string; body: string; is_internal: boolean };

const FIELD: Record<string, string> = { status: "Status", priority: "Priorität", assignee: "Zuständig", customer_id: "Kunde", category_id: "Kategorie" };

function evText(e: Ev, _staff: Map<string, Staff>) {
  const v = (x: string | null) => {
    if (!x) return "–";
    if (e.field === "status") return TICKET_STATUS[x]?.label ?? x;
    if (e.field === "priority") return PRIORITY[x]?.label ?? x;
    return x;
  };
  if (e.event === "erstellt") return "hat das Ticket erstellt";
  if (e.event === "zusammengefuehrt") return `hat ${e.new_value} hierhin zusammengeführt`;
  if (e.event === "zusammengefuehrt_in") return `hat das Ticket in ${e.new_value} zusammengeführt`;
  if (e.field) return `${FIELD[e.field] ?? e.field}: ${v(e.old_value)} → ${v(e.new_value)}`;
  return e.event;
}

function Body({ text }: { text: string }) {
  // Erwähnungen hervorheben, sonst reiner Text (kein HTML)
  const parts = text.split(/(@[\p{L}.\-]{2,60})/gu);
  return (
    <div className="whitespace-pre-wrap break-words text-sm leading-6">
      {parts.map((p, i) => (p.startsWith("@") ? <span key={i} className="rounded bg-brand-soft px-0.5 font-medium text-brand-soft-fg">{p}</span> : <React.Fragment key={i}>{p}</React.Fragment>))}
    </div>
  );
}

export function Conversation({
  ticketId, messages, notes, events, staff, templates, canEdit, hasEmailTarget, contactName, meId,
}: {
  ticketId: string; messages: Msg[]; notes: Note[]; events: Ev[]; staff: Staff[]; templates: Tpl[]; canEdit: boolean; hasEmailTarget: boolean; contactName: string | null; meId: string;
}) {
  const router = useRouter();
  const staffMap = React.useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff]);
  const [mode, setMode] = React.useState<"reply" | "note">(canEdit ? "reply" : "note");
  const [text, setText] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [viaEmail, setViaEmail] = React.useState(hasEmailTarget);
  const [showEvents, setShowEvents] = React.useState(false);
  const [pending, start] = React.useTransition();
  const [uploading, setUploading] = React.useState(false);
  const [mention, setMention] = React.useState<string | null>(null);
  const taRef = React.useRef<HTMLTextAreaElement>(null);

  const items = React.useMemo(() => {
    const all: ({ kind: "msg"; at: string; m: Msg } | { kind: "note"; at: string; n: Note } | { kind: "ev"; at: string; e: Ev })[] = [
      ...messages.map((m) => ({ kind: "msg" as const, at: m.created_at, m })),
      ...notes.map((n) => ({ kind: "note" as const, at: n.created_at, n })),
      ...(showEvents ? events.map((e) => ({ kind: "ev" as const, at: e.created_at, e })) : []),
    ];
    return all.sort((a, b) => a.at.localeCompare(b.at));
  }, [messages, notes, events, showEvents]);

  const upload = async (files: File[], shared = false) => {
    if (!files.length) return;
    setUploading(true);
    const fd = new FormData();
    for (const f of files) fd.append("files", f, f.name);
    if (shared) fd.append("shared", "1");
    const r = await uploadTicketFiles(ticketId, fd);
    setUploading(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(r.message ?? `${files.length} Datei${files.length > 1 ? "en" : ""} hochgeladen`);
    router.refresh();
  };

  // Screenshots per Ctrl+V einfügen
  const onPaste = (e: React.ClipboardEvent) => {
    const files = Array.from(e.clipboardData.files ?? []).filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    e.preventDefault();
    const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");
    upload(files.map((f, i) => new File([f], `Screenshot-${stamp}${i ? `-${i}` : ""}.png`, { type: f.type })), mode === "reply");
  };

  const onChange = (v: string) => {
    setText(v);
    const caret = taRef.current?.selectionStart ?? v.length;
    const m = v.slice(0, caret).match(/@([\p{L}.\-]*)$/u);
    setMention(mode === "note" && m ? m[1].toLowerCase() : null);
  };

  const insertMention = (s: Staff) => {
    const ta = taRef.current;
    if (!ta) return;
    const caret = ta.selectionStart;
    const before = text.slice(0, caret).replace(/@([\p{L}.\-]*)$/u, `@${s.full_name.replace(/\s+/g, ".")} `);
    const next = before + text.slice(caret);
    setText(next);
    setMention(null);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(before.length, before.length);
    });
  };

  const submit = () => {
    if (!text.trim()) return;
    start(async () => {
      const r = mode === "reply" ? await replyToCustomer(ticketId, text, { setStatus: status || undefined, viaEmail: viaEmail && hasEmailTarget }) : await addInternalNote(ticketId, text);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(mode === "reply" ? "Antwort gesendet" : "Interne Notiz gespeichert");
      setText("");
      setStatus("");
      router.refresh();
    });
  };

  const mentionList = mention !== null ? staff.filter((s) => s.id !== meId && (s.full_name.toLowerCase().includes(mention) || s.initials.toLowerCase().startsWith(mention))).slice(0, 6) : [];
  const tpls = templates.filter((t) => (mode === "note" ? t.is_internal : !t.is_internal));

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Verlauf</h2>
        <button type="button" onClick={() => setShowEvents((s) => !s)} className={cn("flex items-center gap-1.5 rounded-md px-2 py-1 text-xs", showEvents ? "bg-surface-3 text-fg" : "text-subtle hover:text-fg")}>
          <History className="size-3.5" /> Änderungen {showEvents ? "ausblenden" : "anzeigen"}
        </button>
      </div>

      <ol className="space-y-3">
        {items.length === 0 && <li className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-subtle">Noch keine Nachrichten</li>}
        {items.map((it) => {
          if (it.kind === "ev")
            return (
              <li key={`e${it.e.id}`} className="flex items-center gap-2 pl-2 text-xs text-subtle">
                <span className="size-1.5 rounded-full bg-border-strong" />
                <span className="font-medium text-muted">{(it.e.actor_id && staffMap.get(it.e.actor_id)?.full_name) || "System"}</span> {evText(it.e, staffMap)}
                <span className="ml-auto whitespace-nowrap">{fmtDateTime(it.e.created_at)}</span>
              </li>
            );
          if (it.kind === "note") {
            const a = it.n.author_id ? staffMap.get(it.n.author_id) : null;
            return (
              <li key={`n${it.n.id}`} className="group rounded-lg border border-[var(--tone-amber-dot)]/30 bg-[var(--tone-amber-bg)]">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 pt-3 text-xs">
                  <Avatar initials={a?.initials ?? "?"} className="size-6 text-[10px]" />
                  <span className="font-medium text-fg">{a?.full_name ?? "Unbekannt"}</span>
                  <span className="inline-flex items-center gap-1 rounded bg-[var(--tone-amber-dot)]/15 px-1.5 py-0.5 font-medium text-[var(--tone-amber-fg)]">
                    <Lock className="size-3" /> Interne Notiz
                  </span>
                  <span className="ml-auto whitespace-nowrap text-subtle" title={fmtDateTime(it.n.created_at)}>
                    {fmtRelative(it.n.created_at)}
                  </span>
                  {it.n.author_id === meId && (
                    <button
                      type="button"
                      className="text-subtle opacity-0 hover:text-[var(--tone-red-fg)] group-hover:opacity-100"
                      aria-label="Notiz löschen"
                      onClick={async () => {
                        const r = await deleteInternalNote(it.n.id);
                        if (!r.ok) toast.error(r.error);
                        else router.refresh();
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
                <div className="px-4 pb-3 pt-1 sm:pl-12">
                  <Body text={it.n.body} />
                </div>
              </li>
            );
          }
          const m = it.m;
          const inbound = m.direction === "inbound";
          const a = m.author_id ? staffMap.get(m.author_id) : null;
          const name = a?.full_name ?? m.author_name ?? m.author_email ?? "Kunde";
          return (
            <li key={`m${m.id}`} className={cn("rounded-lg border bg-surface", inbound ? "border-border" : "border-border")}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 pt-3 text-xs">
                <Avatar initials={a?.initials ?? initials(name)} className={cn("size-6 text-[10px]", inbound && "bg-[var(--tone-blue-bg)] text-[var(--tone-blue-fg)] ring-0")} />
                <span className="font-medium text-fg">{name}</span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap text-subtle">
                  {inbound ? <ArrowDownLeft className="size-3" /> : <ArrowUpRight className="size-3" />}
                  {inbound ? "Kunde" : "Antwort an Kunde"}
                  {m.channel === "email" ? <Mail className="ml-1 size-3" /> : m.channel === "portal" ? <Globe className="ml-1 size-3" /> : null}
                </span>
                {m.email_status === "deaktiviert" && <Badge tone="gray">E-Mail-Versand inaktiv</Badge>}
                {m.email_status === "ausstehend" && <Badge tone="blue">E-Mail ausstehend</Badge>}
                {m.email_status === "fehler" && <Badge tone="red">Keine E-Mail-Adresse</Badge>}
                <span className="ml-auto whitespace-nowrap text-subtle" title={fmtDateTime(m.created_at)}>
                  {fmtRelative(m.created_at)}
                </span>
              </div>
              <div className="px-4 pb-3 pt-1 sm:pl-12">
                <Body text={m.body} />
              </div>
            </li>
          );
        })}
      </ol>

      {/* Eingabe */}
      <div className={cn("mt-4 rounded-lg border bg-surface shadow-xs", mode === "note" ? "border-[var(--tone-amber-dot)]/50" : "border-border")}>
        <div className="flex items-center gap-1 border-b border-border px-2 pt-2">
          {canEdit && (
            <button type="button" onClick={() => setMode("reply")} className={cn("-mb-px flex items-center gap-1.5 border-b-2 px-2.5 pb-2 text-sm", mode === "reply" ? "border-brand font-medium text-fg" : "border-transparent text-subtle hover:text-fg")}>
              <Send className="size-3.5" /> Antwort an Kunde
            </button>
          )}
          <button type="button" onClick={() => setMode("note")} className={cn("-mb-px flex items-center gap-1.5 border-b-2 px-2.5 pb-2 text-sm", mode === "note" ? "border-[var(--tone-amber-dot)] font-medium text-fg" : "border-transparent text-subtle hover:text-fg")}>
            <Lock className="size-3.5" /> Interne Notiz
          </button>
          {tpls.length > 0 && (
            <Menu>
              <MenuTrigger asChild>
                <Button variant="ghost" size="sm" className="mb-1 ml-auto">
                  <FileText /> Vorlage
                </Button>
              </MenuTrigger>
              <MenuContent className="w-64">
                <MenuLabel>Textbausteine</MenuLabel>
                {tpls.map((t) => (
                  <MenuItem key={t.id} onSelect={() => setText((x) => (x ? x + "\n\n" : "") + t.body.replaceAll("{{kontakt}}", contactName ?? "").replaceAll("{{mitarbeiter}}", staffMap.get(meId)?.full_name ?? ""))}>
                    {t.name}
                  </MenuItem>
                ))}
              </MenuContent>
            </Menu>
          )}
        </div>
        {mode === "note" && <p className="flex items-center gap-1.5 px-4 pt-2 text-xs text-[var(--tone-amber-fg)]"><Lock className="size-3" /> Nur für Mitarbeitende sichtbar. Wird nie an Kunden gesendet. Mit @Name erwähnen.</p>}
        <div className="relative">
          <Textarea
            ref={taRef}
            value={text}
            onChange={(e) => onChange(e.target.value)}
            onPaste={onPaste}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submit();
              if (e.key === "Escape") setMention(null);
            }}
            rows={5}
            placeholder={mode === "reply" ? "Antwort an den Kunden schreiben … (Screenshots mit Ctrl+V einfügen)" : "Interne Notiz … @Name erwähnt Kolleginnen und Kollegen"}
            className="rounded-none border-0 shadow-none focus:ring-0"
            aria-label={mode === "reply" ? "Antwort an Kunde" : "Interne Notiz"}
          />
          {mentionList.length > 0 && (
            <ul className="absolute left-3 top-full z-20 mt-1 w-60 rounded-md border border-border bg-surface p-1 shadow-pop">
              {mentionList.map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => insertMention(s)} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-surface-3">
                    <Avatar initials={s.initials} className="size-5 text-[9px]" /> {s.full_name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-border bg-surface-2 px-3 py-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted hover:bg-surface-3">
            {uploading ? <Loader2 className="size-3.5 animate-spin" /> : <Paperclip className="size-3.5" />} Anhang
            <input type="file" multiple className="sr-only" onChange={(e) => upload(Array.from(e.target.files ?? []), mode === "reply")} disabled={uploading} />
          </label>
          {mode === "reply" && (
            <>
              <Checkbox label={hasEmailTarget ? "Auch per E-Mail senden" : "Keine E-Mail-Adresse hinterlegt"} checked={viaEmail && hasEmailTarget} disabled={!hasEmailTarget} onChange={(e) => setViaEmail(e.target.checked)} />
              <Select aria-label="Status nach dem Senden" className="h-7 w-auto text-xs" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">Status beibehalten</option>
                <option value="warten_kunde">Warten auf Kunde</option>
                <option value="geloest">Gelöst</option>
                <option value="in_bearbeitung">In Bearbeitung</option>
              </Select>
            </>
          )}
          <Button variant="primary" size="sm" className="ml-auto" onClick={submit} disabled={pending || !text.trim()}>
            {pending ? <Loader2 className="animate-spin" /> : mode === "reply" ? <Send /> : <Lock />}
            {mode === "reply" ? "Senden" : "Notiz speichern"}
          </Button>
        </div>
      </div>
    </div>
  );
}
