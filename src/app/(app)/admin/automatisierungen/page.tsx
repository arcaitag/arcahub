import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RunJobButton } from "@/components/admin/misc";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Automatisierungen" };

const JOBS: Record<string, { name: string; desc: string; time: string }> = {
  "arca-contracts": { name: "Verträge verlängern", desc: "Verlängert automatisch erneuernde Verträge nach Ablauf der Laufzeit.", time: "täglich 05:30" },
  "arca-maintenance": { name: "Wartungstickets erstellen", desc: "Erstellt Tickets für fällige Wartungspläne inklusive Checkliste, Assets und Dokument.", time: "täglich 06:00" },
  "arca-reminders": { name: "Erinnerungen", desc: "Benachrichtigt bei Kündigungsfristen, Lizenzabläufen, Garantieende und fälligen Dokumentationsprüfungen.", time: "täglich 06:15" },
};
const BLOCKED = [
  ["E-Mail-Abruf support@arca-it.ch", "Neue E-Mails als Tickets erfassen, Antworten zuordnen.", "wartet auf Freigabe und Microsoft-Graph-Zugang"],
  ["Synchronisation RMM / Intune", "Geräte und Alarme übernehmen.", "wartet auf Freigabe und Zugangsdaten"],
];

export default async function Automations() {
  await requireStaff("admin.automations");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("automation_status");
  const rows = (data ?? []) as { job: string; schedule: string; active: boolean; last_run: string | null; last_status: string | null; last_message: string | null }[];
  return (
    <>
      <PageHeader title="Automatisierungen" description="Geplante Abläufe laufen in der Datenbank (Zeiten in Schweizer Zeit, Winterzeit)." />
      <Card className="mb-5 overflow-hidden">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-surface-2 text-left text-xs text-subtle"><tr><th className="px-4 py-2 font-medium">Ablauf</th><th className="px-4 py-2 font-medium">Zeitplan</th><th className="px-4 py-2 font-medium">Letzte Ausführung</th><th className="w-44" /></tr></thead>
          <tbody className="divide-y divide-border">
            {Object.entries(JOBS).map(([k, j]) => {
              const r = rows.find((x) => x.job === k);
              return (
                <tr key={k} className="align-top">
                  <td className="px-4 py-3"><p className="font-medium">{j.name}</p><p className="text-xs text-subtle">{j.desc}</p></td>
                  <td className="px-4 py-3 text-muted">{j.time}{r ? (r.active ? <Badge tone="green" className="ml-2">aktiv</Badge> : <Badge className="ml-2">pausiert</Badge>) : <Badge tone="amber" className="ml-2">nicht geplant</Badge>}</td>
                  <td className="px-4 py-3 text-muted">{r?.last_run ? <>{fmtDateTime(r.last_run)} <Badge tone={r.last_status === "succeeded" ? "green" : "red"} className="ml-1">{r.last_status === "succeeded" ? "ok" : r.last_status}</Badge></> : "noch nie"}</td>
                  <td className="px-4 py-3 text-right"><RunJobButton job={k} /></td>
                </tr>
              );
            })}
            {BLOCKED.map(([n, d, why]) => (
              <tr key={n} className="align-top">
                <td className="px-4 py-3"><p className="font-medium">{n}</p><p className="text-xs text-subtle">{d}</p></td>
                <td className="px-4 py-3"><Badge tone="gray">blockiert</Badge></td>
                <td className="px-4 py-3 text-xs text-subtle" colSpan={2}>{why}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </Card>
      {error && <p className="text-sm text-subtle">Status der Jobs konnte nicht gelesen werden.</p>}
    </>
  );
}
