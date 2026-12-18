import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { listTime } from "@/lib/data/time";
import { Card, CardHeader } from "@/components/ui/card";
import { EntryList } from "@/components/time/entry-list";
import { fmtMinutes, monthEnd, monthStart, todayCH } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Zeiterfassung" };
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

export default async function CustomerTime({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ monat?: string }> }) {
  const s = await requireStaff("time.own");
  const { id } = await params;
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.monat ?? "") ? sp.monat! : todayCH().slice(0, 7);
  const rows = await listTime({ customerId: id, from: monthStart(month + "-01"), to: monthEnd(month + "-01"), userId: s.permissions.has("time.others.view") ? undefined : s.id });
  const total = rows.reduce((a, r) => a + r.duration_minutes, 0);
  const billable = rows.filter((r) => r.billable).reduce((a, r) => a + r.duration_minutes, 0);
  const open = rows.filter((r) => r.billable && r.billing_status === "offen").reduce((a, r) => a + r.duration_minutes, 0);
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(Date.UTC(Number(todayCH().slice(0, 4)), Number(todayCH().slice(5, 7)) - 1 - i, 1)); return d.toISOString().slice(0, 7); });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1">
        {months.map((m) => (
          <Link key={m} href={`/kunden/${id}/zeiterfassung${m === todayCH().slice(0, 7) ? "" : `?monat=${m}`}`} className={cn("rounded-md px-2.5 py-1 text-sm", m === month ? "bg-surface-3 font-medium" : "text-muted hover:text-fg")}>{MONTHS[Number(m.slice(5)) - 1]} {m.slice(0, 4)}</Link>
        ))}
      </div>
      <Card className="overflow-hidden">
        <CardHeader title={`${fmtMinutes(total)} erfasst`} description={`${fmtMinutes(billable)} verrechenbar, davon ${fmtMinutes(open)} noch nicht verrechnet${s.permissions.has("time.others.view") ? "" : " · nur eigene Einträge"}`} />
        <div className="border-t border-border"><EntryList rows={rows} showUser showCustomer={false} /></div>
      </Card>
    </div>
  );
}
