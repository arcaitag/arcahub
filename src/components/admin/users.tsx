"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, KeyRound, Search, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Modal, Sheet } from "@/components/ui/sheet";
import { Checkbox, Field, Input, Select } from "@/components/ui/input";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { Avatar, Notice } from "@/components/ui/misc";
import { ConfirmDialog } from "@/components/ui/confirm";
import { activatePending, createUser, resetPassword, setCustomerAccess, setOverride, updateUser } from "@/lib/actions/admin";
import { lookupCustomerRelations } from "@/lib/actions/lookups";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export type AdminUser = {
  id: string; kind: string; email: string; full_name: string; initials: string | null; job_title: string | null; phone: string | null; role_id: string | null;
  is_active: boolean; restrict_customers: boolean; weekly_hours: number; customer_id: string | null; customer_name: string | null; last_seen_at: string | null;
  created_at: string; must_change_password: boolean; overrides: Record<string, boolean>; customer_ids: string[];
};
type Role = { id: string; key: string; name: string; kind: string; is_system: boolean };
type Perm = { key: string; label: string; category: string; is_financial: boolean };
type Cust = { id: string; name: string; is_internal: boolean };

export function UsersView({ view, users, roles, permissions, customers, selfId, canPerms }: {
  view: "staff" | "portal"; users: AdminUser[]; roles: Role[]; permissions: Perm[]; customers: Cust[]; selfId: string; canPerms: boolean;
}) {
  const [q, setQ] = React.useState("");
  const [edit, setEdit] = React.useState<AdminUser | null>(null);
  const [creating, setCreating] = React.useState(false);
  const roleName = new Map(roles.map((r) => [r.id, r.name]));
  const shown = users.filter((u) => !q || `${u.full_name} ${u.email} ${u.customer_name ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  const pending = shown.filter((u) => u.kind === "pending");
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex gap-1">
          {[["staff", "Mitarbeitende"], ["portal", "Portalbenutzer (Kunden)"]].map(([v, l]) => (
            <Link key={v} href={v === "staff" ? "/admin/mitarbeiter" : "/admin/mitarbeiter?ansicht=portal"} className={cn("rounded-md px-2.5 py-1 text-sm", view === v ? "bg-surface-3 font-medium" : "text-muted hover:text-fg")}>{l}</Link>
          ))}
        </div>
        <div className="relative ml-auto w-64"><Search className="absolute left-2.5 top-2 size-4 text-subtle" /><Input className="pl-8" placeholder="Suchen" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Button variant="primary" onClick={() => setCreating(true)}><UserPlus /> {view === "portal" ? "Portalbenutzer anlegen" : "Mitarbeiter anlegen"}</Button>
      </div>
      {pending.length > 0 && (
        <Notice tone="amber" className="mb-4" title={`${pending.length} Konto${pending.length > 1 ? "en" : ""} wartet auf Freigabe`}>
          Diese Konten haben sich angemeldet, aber noch keine Rolle. Ohne Freigabe sehen sie keine Daten.
        </Notice>
      )}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-surface-2 text-left text-xs text-subtle"><tr>
            <th className="px-4 py-2 font-medium">Name</th>
            {view === "portal" && <th className="px-4 py-2 font-medium">Kunde</th>}
            <th className="px-4 py-2 font-medium">Rolle</th><th className="px-4 py-2 font-medium">Zugriff</th><th className="px-4 py-2 font-medium">Zuletzt aktiv</th><th className="px-4 py-2 font-medium">Status</th>
          </tr></thead>
          <tbody className="divide-y divide-border">
            {shown.map((u) => (
              <tr key={u.id} className="cursor-pointer hover:bg-surface-2" onClick={() => setEdit(u)}>
                <td className="px-4 py-2.5"><div className="flex items-center gap-2.5"><Avatar initials={u.initials ?? "?"} className="size-7 text-[10px]" /><div className="min-w-0"><p className="font-medium">{u.full_name || u.email}{u.id === selfId && <span className="ml-1.5 text-xs font-normal text-subtle">(Sie)</span>}</p><p className="truncate text-xs text-subtle">{u.email}{u.job_title ? ` · ${u.job_title}` : ""}</p></div></div></td>
                {view === "portal" && <td className="px-4 py-2.5 text-muted">{u.customer_name}</td>}
                <td className="px-4 py-2.5">{u.kind === "pending" ? <Badge tone="amber">Freigabe ausstehend</Badge> : roleName.get(u.role_id ?? "") ?? "–"}{Object.keys(u.overrides).length > 0 && <Badge tone="violet" className="ml-1.5">{Object.keys(u.overrides).length} Ausnahmen</Badge>}</td>
                <td className="px-4 py-2.5 text-muted">{u.kind === "customer" ? "Nur eigener Kunde" : u.restrict_customers ? `${u.customer_ids.length} Kunden` : "Alle Kunden"}</td>
                <td className="px-4 py-2.5 text-muted">{u.last_seen_at ? fmtDateTime(u.last_seen_at) : "–"}</td>
                <td className="px-4 py-2.5">{u.is_active ? <Badge tone="green" dot>Aktiv</Badge> : <Badge tone="gray" dot>Inaktiv</Badge>}{u.must_change_password && <Badge tone="blue" className="ml-1.5">Initialpasswort</Badge>}</td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-subtle">Keine Benutzer</td></tr>}
          </tbody>
        </table></div>
      </Card>
      <CreateUser open={creating} onOpenChange={setCreating} portal={view === "portal"} roles={roles} customers={customers} />
      {edit && <EditUser key={edit.id} user={edit} onClose={() => setEdit(null)} roles={roles} permissions={permissions} customers={customers} selfId={selfId} canPerms={canPerms} />}
    </>
  );
}

function PasswordReveal({ password, email }: { password: string; email: string }) {
  return (
    <div className="space-y-3">
      <Notice tone="amber" title="Initialpasswort nur jetzt sichtbar">Bitte persönlich oder über einen sicheren Kanal übergeben. Beim ersten Anmelden muss {email} ein eigenes Passwort setzen. ARCA Hub speichert das Initialpasswort nicht im Klartext.</Notice>
      <div className="flex items-center gap-2 rounded-md border border-border bg-surface-2 px-3 py-2 font-mono text-sm">
        <span className="flex-1 select-all">{password}</span>
        <Button size="icon-sm" variant="ghost" aria-label="Kopieren" onClick={() => navigator.clipboard.writeText(password).then(() => toast.success("Kopiert"))}><Copy /></Button>
      </div>
    </div>
  );
}

function CreateUser({ open, onOpenChange, portal, roles, customers }: { open: boolean; onOpenChange: (o: boolean) => void; portal: boolean; roles: Role[]; customers: Cust[] }) {
  const router = useRouter();
  const choices = roles.filter((r) => r.kind === (portal ? "customer" : "staff"));
  const initial = { full_name: "", email: "", job_title: "", role_key: portal ? "kunde" : "it_mitarbeiter", customer_id: null as string | null, contact_id: null as string | null };
  const [v, setV] = React.useState(initial);
  const [contacts, setContacts] = React.useState<ComboOption[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [done, setDone] = React.useState<{ password: string; email: string } | null>(null);
  React.useEffect(() => { if (v.customer_id) lookupCustomerRelations(v.customer_id).then((r) => setContacts(r.contacts)); else setContacts([]); }, [v.customer_id]);
  const close = (o: boolean) => { onOpenChange(o); if (!o) { setV(initial); setDone(null); } };
  return (
    <Sheet open={open} onOpenChange={close} title={portal ? "Portalbenutzer anlegen" : "Mitarbeiter anlegen"} description={done ? undefined : "Das Konto wird mit einem Initialpasswort angelegt. Die Anmeldung erfordert danach einen Passwortwechsel und für Mitarbeitende MFA."}
      footer={done ? <Button variant="primary" onClick={() => close(false)}>Fertig</Button> : <><Button variant="ghost" onClick={() => close(false)}>Abbrechen</Button><Button variant="primary" disabled={busy || !v.full_name || !v.email || (portal && !v.customer_id)} onClick={async () => {
        setBusy(true);
        const r = await createUser({ ...v, job_title: v.job_title || undefined });
        setBusy(false);
        if (!r.ok) return toast.error(r.error);
        setDone({ password: r.data!.password, email: v.email });
        router.refresh();
      }}>Konto anlegen</Button></>}>
      {done ? <PasswordReveal {...done} /> : (
        <div className="space-y-4">
          {portal && <Field label="Kunde"><Combo options={customers.filter((c) => !c.is_internal).map((c) => ({ value: c.id, label: c.name }))} value={v.customer_id} onChange={(x) => setV({ ...v, customer_id: x, contact_id: null })} placeholder="Kunde wählen" /></Field>}
          {portal && v.customer_id && <Field label="Ansprechpartner" hint="Verknüpft das Konto mit dem Kontakt. Tickets dieses Kontakts sind sichtbar."><Combo options={contacts} value={v.contact_id} onChange={(x) => { const c = contacts.find((o) => o.value === x); setV({ ...v, contact_id: x, full_name: v.full_name || c?.label || "", email: v.email || c?.hint || "" }); }} placeholder="Kontakt wählen" /></Field>}
          <Field label="Name"><Input value={v.full_name} onChange={(e) => setV({ ...v, full_name: e.target.value })} /></Field>
          <Field label="E-Mail"><Input type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></Field>
          {!portal && <Field label="Funktion"><Input value={v.job_title} onChange={(e) => setV({ ...v, job_title: e.target.value })} placeholder="z. B. System Engineer" /></Field>}
          <Field label="Rolle" hint={portal ? "Kundenadministratoren sehen alle Tickets ihrer Firma." : "Standard ist IT-Mitarbeiter ohne Finanzrechte."}>
            <Select value={v.role_key} onChange={(e) => setV({ ...v, role_key: e.target.value })}>{choices.map((r) => <option key={r.id} value={r.key}>{r.name}</option>)}</Select>
          </Field>
        </div>
      )}
    </Sheet>
  );
}

function EditUser({ user, onClose, roles, permissions, customers, selfId, canPerms }: { user: AdminUser; onClose: () => void; roles: Role[]; permissions: Perm[]; customers: Cust[]; selfId: string; canPerms: boolean }) {
  const router = useRouter();
  const self = user.id === selfId;
  const [v, setV] = React.useState({ role_id: user.role_id ?? "", is_active: user.is_active, restrict_customers: user.restrict_customers, job_title: user.job_title ?? "", phone: user.phone ?? "", weekly_hours: String(user.weekly_hours) });
  const [access, setAccess] = React.useState(new Set(user.customer_ids));
  const [ov, setOv] = React.useState<Record<string, boolean>>(user.overrides);
  const [pw, setPw] = React.useState<string | null>(null);
  const [pendingRole, setPendingRole] = React.useState("it_mitarbeiter");
  const [busy, setBusy] = React.useState(false);
  const staffRoles = roles.filter((r) => r.kind === (user.kind === "customer" ? "customer" : "staff"));
  const cats = [...new Set(permissions.map((p) => p.category))];

  async function save() {
    setBusy(true);
    const r = await updateUser(user.id, { role_id: v.role_id, is_active: v.is_active, restrict_customers: v.restrict_customers, job_title: v.job_title || null, phone: v.phone || null, weekly_hours: Number(v.weekly_hours.replace(",", ".")) || 0 });
    if (r.ok && canPerms && user.kind === "staff") {
      const a = await setCustomerAccess(user.id, [...access]);
      if (!a.ok) { setBusy(false); return toast.error(a.error); }
    }
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("Gespeichert");
    router.refresh();
    onClose();
  }

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} width="lg" title={user.full_name || user.email} description={`${user.email} · angelegt ${fmtDateTime(user.created_at)}`}
      footer={user.kind === "pending" ? undefined : <><Button variant="ghost" onClick={onClose}>Abbrechen</Button><Button variant="primary" disabled={busy} onClick={save}>Speichern</Button></>}>
      {user.kind === "pending" ? (
        <div className="space-y-4">
          <Notice tone="amber" title="Freigabe ausstehend">Dieses Konto hat sich angemeldet, ist aber noch keiner Rolle zugewiesen.</Notice>
          <Field label="Rolle"><Select value={pendingRole} onChange={(e) => setPendingRole(e.target.value)}>{roles.filter((r) => r.kind === "staff").map((r) => <option key={r.id} value={r.key}>{r.name}</option>)}</Select></Field>
          <Button variant="primary" onClick={async () => { const r = await activatePending(user.id, pendingRole); if (!r.ok) return toast.error(r.error); toast.success("Freigegeben"); router.refresh(); onClose(); }}>Konto freigeben</Button>
        </div>
      ) : (
        <div className="space-y-6">
          {self && <Notice tone="blue">Die eigene Rolle, den eigenen Status und eigene Ausnahmen kann niemand selbst ändern.</Notice>}
          <section className="grid gap-4 sm:grid-cols-2">
            <Field label="Rolle"><Select value={v.role_id} disabled={self} onChange={(e) => setV({ ...v, role_id: e.target.value })}>{staffRoles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Field>
            <Field label="Status"><Select value={v.is_active ? "1" : "0"} disabled={self} onChange={(e) => setV({ ...v, is_active: e.target.value === "1" })}><option value="1">Aktiv</option><option value="0">Inaktiv (gesperrt)</option></Select></Field>
            {user.kind === "staff" && <>
              <Field label="Funktion"><Input value={v.job_title} onChange={(e) => setV({ ...v, job_title: e.target.value })} /></Field>
              <Field label="Telefon"><Input value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></Field>
              <Field label="Sollstunden pro Woche"><Input inputMode="decimal" value={v.weekly_hours} onChange={(e) => setV({ ...v, weekly_hours: e.target.value })} /></Field>
            </>}
          </section>

          {user.kind === "staff" && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">Kundenzugriff</h3>
              <Checkbox label="Nur ausgewählte Kunden sichtbar" checked={v.restrict_customers} disabled={self} onChange={(e) => setV({ ...v, restrict_customers: e.target.checked })} />
              {v.restrict_customers && (canPerms ? (
                <div className="mt-2 max-h-56 space-y-1 overflow-y-auto rounded-md border border-border p-2">
                  {customers.map((c) => <Checkbox key={c.id} label={c.name} checked={access.has(c.id)} disabled={self} onChange={(e) => { const n = new Set(access); if (e.target.checked) n.add(c.id); else n.delete(c.id); setAccess(n); }} />)}
                </div>
              ) : <p className="mt-2 text-xs text-subtle">Die Kundenauswahl kann nur ändern, wer Rechte verwalten darf.</p>)}
            </section>
          )}

          {user.kind === "staff" && canPerms && (
            <section>
              <h3 className="text-sm font-semibold">Ausnahmen zur Rolle</h3>
              <p className="mb-2 text-xs text-subtle">Einzelne Rechte zusätzlich erlauben oder trotz Rolle verweigern. Änderungen gelten sofort.</p>
              <div className="divide-y divide-border rounded-md border border-border">
                {cats.map((cat) => (
                  <div key={cat} className="px-3 py-2">
                    <p className="mb-1 text-xs font-medium text-subtle">{cat}</p>
                    {permissions.filter((p) => p.category === cat).map((p) => {
                      const cur = p.key in ov ? (ov[p.key] ? "erlaubt" : "verweigert") : "standard";
                      return (
                        <div key={p.key} className="flex items-center justify-between gap-3 py-1 text-sm">
                          <span>{p.label}{p.is_financial && <Badge tone="amber" className="ml-1.5">Finanzen</Badge>}</span>
                          <Select className="h-7 w-36 text-xs" value={cur} disabled={self} onChange={async (e) => {
                            const val = e.target.value as "standard" | "erlaubt" | "verweigert";
                            const r = await setOverride(user.id, p.key, val);
                            if (!r.ok) return toast.error(r.error);
                            const n = { ...ov }; if (val === "standard") delete n[p.key]; else n[p.key] = val === "erlaubt"; setOv(n);
                            router.refresh();
                          }}>
                            <option value="standard">Wie Rolle</option><option value="erlaubt">Erlauben</option><option value="verweigert">Verweigern</option>
                          </Select>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </section>
          )}

          {!self && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">Passwort</h3>
              {pw ? <PasswordReveal password={pw} email={user.email} /> : (
                <ConfirmDialog title="Passwort zurücksetzen?" description="Es wird ein neues Initialpasswort erzeugt. Das bisherige Passwort funktioniert danach nicht mehr." confirmLabel="Zurücksetzen"
                  trigger={<Button variant="secondary"><KeyRound /> Initialpasswort neu setzen</Button>}
                  onConfirm={async () => { const r = await resetPassword(user.id); if (!r.ok) return toast.error(r.error); setPw(r.data!.password); router.refresh(); }} />
              )}
            </section>
          )}
        </div>
      )}
    </Sheet>
  );
}
