"use client";
import Link from "next/link";
import { Car, Receipt, Lock } from "lucide-react";
import { useShell } from "@/components/app/shell-context";
import { Badge } from "@/components/ui/badge";
import { BILLING_STATUS, WORK_LOCATION } from "@/lib/labels";
import { fmtDate, fmtMinutes } from "@/lib/format";
import type { TimeRow } from "@/lib/data/time";
import { cn } from "@/lib/utils";

export function useEditEntry() {
  const { openTimeEntry, userId, permissions } = useShell();
  return (e: TimeRow) => {
    const own = e.user_id === userId;
    const locked = e.billing_status === "verrechnet" || e.billing_status === "freigegeben" || (!own && !permissions.has("time.others.edit"));
    openTimeEntry({
      id: e.id, user_id: e.user_id, customer_id: e.customer_id, ticket_id: e.ticket_id, project_id: e.project_id, entry_date: e.entry_date, start_time: e.start_time, end_time: e.end_time,
      duration_minutes: e.duration_minutes, activity: e.activity, service_category_id: e.service_category_id, work_location: e.work_location, billable: e.billable,
      travel_minutes: e.travel_minutes, expenses_chf: e.expenses_chf, expenses_note: e.expenses_note, internal_note: e.internal_note, locked,
    });
  };
}

export function EntryList({ rows, showUser, showCustomer = true, showDate = true }: { rows: TimeRow[]; showUser?: boolean; showCustomer?: boolean; showDate?: boolean }) {
  const edit = useEditEntry();
  if (!rows.length) return <p className="px-4 py-8 text-center text-sm text-subtle">Keine Zeiteinträge im gewählten Zeitraum</p>;
  return (
    <div className="overflow-x-auto"><table className="w-full text-sm">
      <thead className="bg-surface-2 text-left text-xs text-subtle">
        <tr>
          {showDate && <th className="w-24 px-4 py-2 font-medium">Datum</th>}
          {showUser && <th className="hidden px-4 py-2 font-medium md:table-cell">Person</th>}
          <th className="px-4 py-2 font-medium">Tätigkeit</th>
          {showCustomer && <th className="hidden px-4 py-2 font-medium lg:table-cell">Kunde</th>}
          <th className="hidden px-4 py-2 font-medium xl:table-cell">Leistung</th>
          <th className="w-20 px-4 py-2 text-right font-medium">Dauer</th>
          <th className="hidden w-32 px-4 py-2 font-medium sm:table-cell">Status</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {rows.map((e) => (
          <tr key={e.id} className={cn("cursor-pointer hover:bg-surface-2", !e.billable && "text-muted")} onClick={() => edit(e)}>
            {showDate && <td className="px-4 py-2 align-top tabular text-muted">{fmtDate(e.entry_date)}<div className="text-xs text-subtle">{e.start_time ? `${e.start_time}–${e.end_time ?? ""}` : ""}</div></td>}
            {showUser && <td className="hidden px-4 py-2 align-top md:table-cell">{e.user_name}</td>}
            <td className="px-4 py-2 align-top">
              <p className="line-clamp-2">{e.activity}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-subtle">
                {e.ticket_number && <Link href={`/tickets/${e.ticket_number}`} onClick={(x) => x.stopPropagation()} className="font-mono hover:text-brand">ARCA-{e.ticket_number}</Link>}
                {e.project_name && <span>{e.project_name}</span>}
                <span>{WORK_LOCATION[e.work_location]}</span>
                {e.travel_minutes > 0 && <span className="inline-flex items-center gap-0.5"><Car className="size-3" /> {fmtMinutes(e.travel_minutes)}</span>}
                {e.expenses_chf > 0 && <span className="inline-flex items-center gap-0.5"><Receipt className="size-3" /> Spesen</span>}
              </p>
            </td>
            {showCustomer && <td className="hidden px-4 py-2 align-top text-muted lg:table-cell">{e.customer_name}</td>}
            <td className="hidden px-4 py-2 align-top text-muted xl:table-cell">{e.service_name}{!e.billable && <span className="block text-xs">nicht verrechenbar</span>}</td>
            <td className="px-4 py-2 text-right align-top tabular font-medium">{fmtMinutes(e.duration_minutes).replace(" h", "")}</td>
            <td className="hidden px-4 py-2 align-top sm:table-cell">
              <Badge tone={BILLING_STATUS[e.billing_status]?.tone}>{e.billing_status === "verrechnet" && <Lock className="size-3" />}{BILLING_STATUS[e.billing_status]?.label}</Badge>
            </td>
          </tr>
        ))}
      </tbody>
    </table></div>
  );
}
