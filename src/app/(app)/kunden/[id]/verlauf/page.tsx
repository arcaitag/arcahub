import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { AUDIT_ACTION, AUDIT_TABLE, auditSummary } from "@/lib/audit-labels";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Änderungshistorie" };
const PAGE = 100;

export default async function CustomerHistory({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ seite?: string }> }) {
  await requireStaff("audit.view");
  const { id } = await params;
  const page = Math.max(0, Number((await searchParams).seite ?? 0) || 0);
  const supabase = await createClient();
  const [{ data }, { data: staff }] = await Promise.all([
    supabase.from("audit_log").select("id, table_name, record_id, action, actor_id, changed, is_financial, created_at").eq("customer_id", id).order("created_at", { ascending: false }).range(page * PAGE, page * PAGE + PAGE),
    supabase.rpc("staff_directory"),
  ]);
  const rows = (data ?? []) as { id: number; table_name: string; record_id: string | null; action: string; actor_id: string | null; changed: Record<string, unknown> | null; is_financial: boolean; created_at: string }[];
  const names = new Map(((staff ?? []) as { id: string; full_name: string }[]).map((x) => [x.id, x.full_name]));
  const more = rows.length > PAGE;
  return (
    <Card className="overflow-hidden">
      <CardHeader title="Änderungshistorie" description="Protokoll aller Änderungen an diesem Kunden und seinen Daten. Einträge können nicht verändert werden." />
      {rows.length ? (
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-surface-2 text-left text-xs text-subtle"><tr><th className="w-40 px-4 py-2 font-medium">Zeitpunkt</th><th className="w-40 px-4 py-2 font-medium">Person</th><th className="w-48 px-4 py-2 font-medium">Bereich</th><th className="px-4 py-2 font-medium">Änderung</th></tr></thead>
          <tbody className="divide-y divide-border">
            {rows.slice(0, PAGE).map((r) => (
              <tr key={r.id} className="align-top">
                <td className="px-4 py-2 tabular text-muted">{fmtDateTime(r.created_at)}</td>
                <td className="px-4 py-2">{r.actor_id ? names.get(r.actor_id) ?? "Ehemalige Person" : "System"}</td>
                <td className="px-4 py-2"><Badge tone={AUDIT_ACTION[r.action]?.tone ?? "gray"}>{AUDIT_ACTION[r.action]?.label ?? r.action}</Badge> <span className="ml-1 text-muted">{AUDIT_TABLE[r.table_name] ?? r.table_name}</span></td>
                <td className="max-w-xl break-words px-4 py-2 text-muted">{auditSummary(r.action, r.changed)}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      ) : <EmptyState className="py-12" title="Keine Einträge" />}
      {(page > 0 || more) && (
        <div className="flex justify-between border-t border-border px-4 py-2">
          {page > 0 ? <Button asChild size="sm" variant="ghost"><Link href={`/kunden/${id}/verlauf?seite=${page - 1}`}>Neuere</Link></Button> : <span />}
          {more && <Button asChild size="sm" variant="ghost"><Link href={`/kunden/${id}/verlauf?seite=${page + 1}`}>Ältere</Link></Button>}
        </div>
      )}
    </Card>
  );
}
