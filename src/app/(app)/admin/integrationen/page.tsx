import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Notice } from "@/components/ui/misc";
import { IntegrationToggle } from "@/components/admin/misc";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Integrationen" };

/** Welche Server-Secrets eine Integration braucht. Es wird nur geprüft, ob sie gesetzt sind, nie ihr Inhalt. */
const SECRETS: Record<string, string[]> = {
  microsoft_graph_mail: ["GRAPH_TENANT_ID", "GRAPH_CLIENT_ID", "GRAPH_CLIENT_SECRET", "SUPABASE_SECRET_KEY", "CRON_SECRET"],
  entra_sso: ["SUPABASE_AZURE_CLIENT_ID"],
  microsoft365: ["GRAPH_TENANT_ID", "GRAPH_CLIENT_ID", "GRAPH_CLIENT_SECRET"],
  intune: ["GRAPH_TENANT_ID", "GRAPH_CLIENT_ID", "GRAPH_CLIENT_SECRET"],
  ninjaone: ["NINJAONE_CLIENT_ID", "NINJAONE_CLIENT_SECRET"],
  teamviewer: ["TEAMVIEWER_API_TOKEN"],
  unifi: ["UNIFI_API_KEY"],
  fortigate: ["FORTIGATE_API_TOKEN"],
};

export default async function Integrations() {
  const s = await requireStaff("admin.integrations");
  const supabase = await createClient();
  const [{ data }, { data: staff }] = await Promise.all([supabase.from("integrations").select("key, name, category, description, enabled, approved_by, approved_at, last_sync_at, last_status").order("category"), supabase.rpc("staff_directory")]);
  const names = new Map(((staff ?? []) as { id: string; full_name: string }[]).map((x) => [x.id, x.full_name]));
  void s;
  return (
    <>
      <PageHeader title="Integrationen" description="Externe Anbindungen werden erst nach Ihrer Freigabe eingerichtet. Zugangsdaten liegen ausschliesslich in der serverseitigen Secret-Verwaltung, nie in der Datenbank." />
      <Notice tone="blue" className="mb-5" title="Aktuell ist keine Integration aktiv">Es werden keine Daten von externen Systemen abgerufen oder E-Mails versendet. Funktionen, die darauf angewiesen sind, sind in der Oberfläche als blockiert markiert.</Notice>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-surface-2 text-left text-xs text-subtle"><tr><th className="px-4 py-2 font-medium">Integration</th><th className="px-4 py-2 font-medium">Kategorie</th><th className="px-4 py-2 font-medium">Zugangsdaten</th><th className="px-4 py-2 font-medium">Status</th><th className="px-4 py-2 font-medium">Freigabe</th></tr></thead>
          <tbody className="divide-y divide-border">
            {(data ?? []).map((i) => {
              const needed = SECRETS[i.key] ?? [];
              const configured = needed.length > 0 && needed.every((k) => !!process.env[k]);
              return (
                <tr key={i.key} className="align-top">
                  <td className="px-4 py-3"><p className="font-medium">{i.name}</p><p className="text-xs text-subtle">{i.description}</p></td>
                  <td className="px-4 py-3 text-muted">{i.category}</td>
                  <td className="px-4 py-3">{configured ? <Badge tone="green">hinterlegt</Badge> : <Badge tone="gray">nicht hinterlegt</Badge>}</td>
                  <td className="px-4 py-3">{i.enabled && configured ? <Badge tone="green" dot>bereit</Badge> : i.enabled ? <Badge tone="amber" dot>freigegeben, nicht eingerichtet</Badge> : <Badge tone="gray" dot>blockiert</Badge>}{i.last_status && <p className="mt-1 text-xs text-subtle">{i.last_status}</p>}</td>
                  <td className="px-4 py-3"><IntegrationToggle id={i.key} name={i.name} enabled={i.enabled} />{i.approved_at && <p className="mt-1 text-xs text-subtle">{names.get(i.approved_by ?? "") ?? ""} · {fmtDateTime(i.approved_at)}</p>}</td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      </Card>
    </>
  );
}
