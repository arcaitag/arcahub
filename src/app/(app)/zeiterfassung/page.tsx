import { requireStaff } from "@/lib/auth";
import { listTime } from "@/lib/data/time";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { WeekGrid, WeekNav } from "@/components/time/week";
import { EntryList } from "@/components/time/entry-list";
import { addDays, fmtMinutes, todayCH, weekStart } from "@/lib/format";

export const metadata = { title: "Zeiterfassung" };

export default async function TimePage({ searchParams }: { searchParams: Promise<{ woche?: string; person?: string }> }) {
  const s = await requireStaff("time.own");
  const sp = await searchParams;
  const week = weekStart(/^\d{4}-\d{2}-\d{2}$/.test(sp.woche ?? "") ? sp.woche! : todayCH());
  const canOthers = s.permissions.has("time.others.view");
  const person = canOthers && sp.person && /^[0-9a-f-]{36}$/i.test(sp.person) ? sp.person : s.id;
  const supabase = await createClient();
  const [rows, staff] = await Promise.all([
    listTime({ userId: person, from: week, to: addDays(week, 6) }),
    canOthers ? supabase.rpc("staff_directory") : Promise.resolve({ data: null }),
  ]);
  const total = rows.reduce((a, r) => a + r.duration_minutes, 0);
  const billable = rows.filter((r) => r.billable).reduce((a, r) => a + r.duration_minutes, 0);
  const travel = rows.reduce((a, r) => a + r.travel_minutes, 0);
  const byCustomer = new Map<string, number>();
  for (const r of rows) byCustomer.set(r.customer_name, (byCustomer.get(r.customer_name) ?? 0) + r.duration_minutes);
  return (
    <>
      <PageHeader title="Zeiterfassung" description="Erfasste Zeiten pro Woche. Einträge anklicken zum Bearbeiten. Verrechnete Einträge sind gesperrt." />
      <div className="mb-4"><WeekNav week={week} person={person} people={(staff.data as { id: string; full_name: string }[] | null) ?? undefined} /></div>
      <div className="mb-5 grid grid-cols-3 gap-2 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <Card><CardBody className="p-3 sm:p-4"><p className="text-xs text-subtle">Total Woche</p><p className="mt-1 text-xl font-semibold tabular">{fmtMinutes(total)}</p></CardBody></Card>
        <Card><CardBody className="p-3 sm:p-4"><p className="text-xs text-subtle">Verrechenbar</p><p className="mt-1 text-xl font-semibold tabular">{fmtMinutes(billable)}</p><p className="text-xs text-subtle">{total ? Math.round((billable / total) * 100) : 0} %<span className="hidden sm:inline"> der Arbeitszeit</span></p></CardBody></Card>
        <Card><CardBody className="p-3 sm:p-4"><p className="text-xs text-subtle">Reisezeit</p><p className="mt-1 text-xl font-semibold tabular">{fmtMinutes(travel)}</p></CardBody></Card>
        <Card className="col-span-3 sm:col-span-1"><CardBody className="p-3 sm:p-4"><p className="text-xs text-subtle">Kunden</p><p className="mt-1 truncate text-sm">{[...byCustomer.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${fmtMinutes(v)}`).join(" · ") || "–"}</p></CardBody></Card>
      </div>
      <WeekGrid week={week} rows={rows} />
      <Card className="mt-5 overflow-hidden">
        <CardHeader title="Einträge" description={`${rows.length} Einträge`} />
        <div className="border-t border-border"><EntryList rows={rows} /></div>
      </Card>
    </>
  );
}
