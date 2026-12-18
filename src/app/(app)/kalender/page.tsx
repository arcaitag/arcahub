import { requireStaff } from "@/lib/auth";
import { calendarItems } from "@/lib/data/calendar";
import { PageHeader } from "@/components/app/page-header";
import { MonthCalendar } from "@/components/calendar/month";
import { addDays, monthEnd, todayCH, weekStart } from "@/lib/format";

export const metadata = { title: "Kalender" };

export default async function Calendar({ searchParams }: { searchParams: Promise<{ monat?: string }> }) {
  const s = await requireStaff("calendar.view");
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.monat ?? "") ? sp.monat! : todayCH().slice(0, 7);
  const from = weekStart(month + "-01");
  const to = addDays(weekStart(monthEnd(month + "-01")), 6);
  const items = await calendarItems(s, from, to);
  return (
    <>
      <PageHeader title="Kalender" description="Termine, geplante Tickets, Wartungen, Meilensteine und Kündigungsfristen" />
      <MonthCalendar month={month} items={items} userId={s.id} />
    </>
  );
}
