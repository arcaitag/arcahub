import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { portalContext, portalReports } from "@/lib/data/portal";
import { Card } from "@/components/ui/card";
import { fmtChf, fmtDate, fmtMinutes } from "@/lib/format";

export const metadata = { title: "Leistungsrapporte" };

export default async function PortalReports() {
  const ctx = await portalContext();
  if (!ctx?.can_view_reports) notFound();
  const rows = await portalReports();
  const anyAmounts = rows.some((r) => r.with_amounts);
  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Leistungsrapporte</h1>
      <p className="mb-4 text-sm text-muted">Von Arca-IT freigegebene Rapporte über die erbrachten Leistungen.</p>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-surface-2 text-left text-xs text-subtle"><tr><th className="px-4 py-2 font-medium">Rapport</th><th className="px-4 py-2 font-medium">Zeitraum</th><th className="px-4 py-2 text-right font-medium">Zeit</th>{anyAmounts && <th className="px-4 py-2 text-right font-medium">Total inkl. MWST</th>}<th className="w-24" /></tr></thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-2.5 font-mono text-xs font-medium">{r.number}</td>
                <td className="px-4 py-2.5 text-muted">{fmtDate(r.period_start)} – {fmtDate(r.period_end)}</td>
                <td className="px-4 py-2.5 text-right tabular">{fmtMinutes(r.total_minutes)}</td>
                {anyAmounts && <td className="px-4 py-2.5 text-right tabular">{r.with_amounts ? fmtChf(r.total_chf) : "–"}</td>}
                <td className="px-4 py-2.5 text-right"><a href={`/api/portal/rapporte/${r.id}/pdf`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-brand"><Download className="size-4" /> PDF</a></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5} className="px-4 py-10 text-center text-subtle">Noch keine Rapporte freigegeben</td></tr>}
          </tbody>
        </table></div>
      </Card>
    </>
  );
}
