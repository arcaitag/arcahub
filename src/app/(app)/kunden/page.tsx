import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { CustomerList } from "@/components/customers/customer-list";
import { NewCustomerButton } from "@/components/customers/customer-form";
import { OPEN_STATUSES } from "@/lib/labels";

export const metadata = { title: "Kunden" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ archiv?: string }> }) {
  const s = await requireStaff("customers.view");
  const sp = await searchParams;
  const supabase = await createClient();
  let cq = supabase.from("customers").select("id, number, name, short_name, city, status, is_internal, archived_at, account_manager:profiles!customers_account_manager_id_fkey(full_name, initials)").order("is_internal", { ascending: false }).order("name");
  cq = sp.archiv === "1" ? cq.not("archived_at", "is", null) : cq.is("archived_at", null);
  const [customers, open, assets, reqs] = await Promise.all([
    cq,
    supabase.from("tickets").select("customer_id").is("archived_at", null).in("status", OPEN_STATUSES),
    supabase.from("assets").select("customer_id").is("archived_at", null),
    supabase.from("doc_requirement_status").select("customer_id, status"),
  ]);
  const count = (rows: { customer_id: string }[] | null) => {
    const m = new Map<string, number>();
    for (const r of rows ?? []) m.set(r.customer_id, (m.get(r.customer_id) ?? 0) + 1);
    return m;
  };
  const openM = count(open.data);
  const assetM = count(assets.data);
  const docM = new Map<string, { ok: number; total: number }>();
  for (const r of reqs.data ?? []) {
    if (r.status === "nicht_relevant") continue;
    const x = docM.get(r.customer_id) ?? { ok: 0, total: 0 };
    x.total++;
    if (r.status === "vollstaendig") x.ok++;
    docM.set(r.customer_id, x);
  }
  const rows = ((customers.data ?? []) as unknown as { id: string; number: string; name: string; short_name: string | null; city: string | null; status: string; is_internal: boolean; account_manager: { full_name: string; initials: string } | null }[]).map((c) => ({
    id: c.id, number: c.number, name: c.name, city: c.city, status: c.status, is_internal: c.is_internal,
    manager: c.account_manager?.full_name ?? null, managerInitials: c.account_manager?.initials ?? null,
    open: openM.get(c.id) ?? 0, assets: assetM.get(c.id) ?? 0,
    docs: docM.get(c.id) ? Math.round((docM.get(c.id)!.ok / docM.get(c.id)!.total) * 100) : null,
  }));

  return (
    <>
      <PageHeader
        title="Kunden"
        description={`${rows.length} ${sp.archiv === "1" ? "archivierte " : ""}Kunden`}
        actions={
          <>
            <Link href={sp.archiv === "1" ? "/kunden" : "/kunden?archiv=1"} className="text-sm text-subtle hover:text-fg">
              {sp.archiv === "1" ? "Aktive Kunden" : "Archiv"}
            </Link>
            {s.permissions.has("customers.manage") && <NewCustomerButton />}
          </>
        }
      />
      <Card className="overflow-hidden">
        <CustomerList rows={rows} />
      </Card>
    </>
  );
}
