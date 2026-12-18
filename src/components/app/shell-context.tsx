"use client";
import * as React from "react";

export type TimeEntryPrefill = {
  id?: string;
  customer_id?: string | null;
  ticket_id?: string | null;
  project_id?: string | null;
  entry_date?: string;
  start_time?: string | null;
  end_time?: string | null;
  duration_minutes?: number;
  activity?: string | null;
  service_category_id?: string | null;
  work_location?: string;
  billable?: boolean;
  travel_minutes?: number;
  expenses_chf?: number;
  expenses_note?: string | null;
  internal_note?: string | null;
  user_id?: string | null;
  fromTimer?: boolean;
  locked?: boolean;
};

type ShellCtx = {
  userId: string;
  permissions: Set<string>;
  openSearch: () => void;
  openTimeEntry: (prefill?: TimeEntryPrefill) => void;
};

const Ctx = React.createContext<ShellCtx | null>(null);
export const ShellProvider = Ctx.Provider;

export function useShell() {
  const c = React.useContext(Ctx);
  if (!c) throw new Error("useShell ausserhalb der App");
  return c;
}

export function useCan(perm: string) {
  const c = React.useContext(Ctx);
  return !!c?.permissions.has(perm);
}
