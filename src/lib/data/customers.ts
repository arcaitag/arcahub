import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export const getCustomer = cache(async (id: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("customers")
    .select("*, sla_policies(name), account_manager:profiles!customers_account_manager_id_fkey(id, full_name, initials), deputy:profiles!customers_deputy_id_fkey(id, full_name, initials)")
    .eq("id", id)
    .maybeSingle();
  return data as
    | (Record<string, unknown> & {
        id: string; number: string; name: string; short_name: string | null; status: string; is_internal: boolean; street: string | null; postal_code: string | null; city: string | null;
        country: string; phone: string | null; email: string | null; website: string | null; domains: string[]; industry: string | null; opening_hours: string | null; support_hours: string | null;
        account_manager_id: string | null; deputy_id: string | null; sla_policy_id: string | null; support_agreement: string | null; internal_notes: string | null; password_manager_ref: string | null;
        archived_at: string | null; created_at: string; updated_at: string;
        sla_policies: { name: string } | null; account_manager: { id: string; full_name: string; initials: string } | null; deputy: { id: string; full_name: string; initials: string } | null;
      })
    | null;
});
