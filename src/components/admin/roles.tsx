"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Lock, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/sheet";
import { Field, Input, Select } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/confirm";
import { Tooltip } from "@/components/ui/menu";
import { createRole, deleteRole, setRolePermission } from "@/lib/actions/admin";

type Role = { id: string; key: string; name: string; description: string | null; kind: string; is_system: boolean };
type Perm = { key: string; label: string; description: string | null; category: string; is_financial: boolean };

export function RoleMatrix({ roles, permissions, granted, counts }: { roles: Role[]; permissions: Perm[]; granted: string[]; counts: Record<string, number> }) {
  const router = useRouter();
  const [set, setSet] = React.useState(new Set(granted));
  const [kind, setKind] = React.useState<"staff" | "customer">("staff");
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  React.useEffect(() => setSet(new Set(granted)), [granted]);
  const cols = roles.filter((r) => r.kind === kind);
  const perms = permissions.filter((p) => (kind === "customer" ? p.key.startsWith("portal.") : !p.key.startsWith("portal.")));
  const cats = [...new Set(perms.map((p) => p.category))];

  async function toggle(role: Role, p: Perm, on: boolean) {
    const k = `${role.id}:${p.key}`;
    setBusyKey(k);
    const r = await setRolePermission(role.id, p.key, on);
    setBusyKey(null);
    if (!r.ok) return toast.error(r.error);
    const n = new Set(set); if (on) n.add(k); else n.delete(k); setSet(n);
    toast.success(`${role.name}: ${p.label} ${on ? "erteilt" : "entzogen"}`);
    router.refresh();
  }

  return (
    <>
      <div className="mb-4 flex items-center gap-2">
        {([["staff", "Mitarbeiterrollen"], ["customer", "Portalrollen"]] as const).map(([v, l]) => <button key={v} onClick={() => setKind(v)} className={`rounded-md px-2.5 py-1 text-sm ${kind === v ? "bg-surface-3 font-medium" : "text-muted hover:text-fg"}`}>{l}</button>)}
        {kind === "staff" && <Button className="ml-auto" variant="primary" onClick={() => setCreating(true)}><Plus /> Rolle anlegen</Button>}
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-surface-2 text-xs text-subtle">
            <tr>
              <th className="min-w-64 px-4 py-2 text-left font-medium">Berechtigung</th>
              {cols.map((r) => (
                <th key={r.id} className="min-w-28 px-2 py-2 text-center font-medium">
                  <div className="flex flex-col items-center gap-0.5">
                    <span className="text-fg">{r.name}</span>
                    <span className="font-normal">{counts[r.id] ?? 0} aktiv</span>
                    {!r.is_system && (
                      <ConfirmDialog title={`Rolle «${r.name}» löschen?`} confirmLabel="Löschen" destructive description="Nur möglich, wenn die Rolle niemandem zugewiesen ist."
                        trigger={<button className="text-subtle hover:text-[var(--tone-red-dot)]" aria-label="Rolle löschen"><Trash2 className="size-3.5" /></button>}
                        onConfirm={async () => { const x = await deleteRole(r.id); if (!x.ok) return toast.error(x.error); toast.success("Rolle gelöscht"); router.refresh(); }} />
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          {cats.map((cat) => (
            <tbody key={cat} className="divide-y divide-border border-t border-border">
              <tr className="bg-surface-2/60"><td colSpan={cols.length + 1} className="px-4 py-1.5 text-xs font-semibold">{cat}</td></tr>
              {perms.filter((p) => p.category === cat).map((p) => (
                <tr key={p.key} className="hover:bg-surface-2/50">
                  <td className="px-4 py-1.5">
                    <span>{p.label}</span>{p.is_financial && <Badge tone="amber" className="ml-1.5">Finanzen</Badge>}
                    {p.description && <p className="text-xs text-subtle">{p.description}</p>}
                  </td>
                  {cols.map((r) => {
                    const k = `${r.id}:${p.key}`;
                    const fixed = r.key === "superadmin";
                    return (
                      <td key={r.id} className="px-2 py-1.5 text-center">
                        {fixed ? (
                          <Tooltip content="Superadministrator hat feste Rechte"><span className="inline-flex"><Lock className="size-3.5 text-subtle" /></span></Tooltip>
                        ) : (
                          <input type="checkbox" aria-label={`${r.name}: ${p.label}`} className="size-4 cursor-pointer accent-[var(--brand)]" checked={set.has(k)} disabled={busyKey === k}
                            onChange={(e) => toggle(r, p, e.target.checked)} />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </Card>
      <CreateRole open={creating} onOpenChange={setCreating} roles={roles.filter((r) => r.kind === "staff")} />
    </>
  );
}

function CreateRole({ open, onOpenChange, roles }: { open: boolean; onOpenChange: (o: boolean) => void; roles: Role[] }) {
  const router = useRouter();
  const [v, setV] = React.useState({ name: "", description: "", copy_from: "" });
  const [busy, setBusy] = React.useState(false);
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Rolle anlegen" description="Finanzrechte werden beim Kopieren nicht übernommen und müssen bewusst erteilt werden."
      footer={<><Button variant="ghost" onClick={() => onOpenChange(false)}>Abbrechen</Button><Button variant="primary" disabled={busy || v.name.trim().length < 2} onClick={async () => {
        setBusy(true);
        const r = await createRole({ name: v.name, description: v.description, copy_from: v.copy_from || null });
        setBusy(false);
        if (!r.ok) return toast.error(r.error);
        toast.success("Rolle angelegt");
        setV({ name: "", description: "", copy_from: "" });
        onOpenChange(false);
        router.refresh();
      }}>Anlegen</Button></>}>
      <div className="space-y-4">
        <Field label="Name"><Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} maxLength={60} /></Field>
        <Field label="Beschreibung"><Input value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} maxLength={200} /></Field>
        <Field label="Rechte übernehmen von"><Select value={v.copy_from} onChange={(e) => setV({ ...v, copy_from: e.target.value })}><option value="">Keine (leere Rolle)</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Field>
      </div>
    </Modal>
  );
}
