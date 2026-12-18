import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getCustomer } from "@/lib/data/customers";
import { Card, CardBody } from "@/components/ui/card";
import { CustomerForm } from "@/components/customers/customer-form";

export const metadata = { title: "Stammdaten" };

export default async function MasterData({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff("customers.view");
  const { id } = await params;
  const c = await getCustomer(id);
  if (!c) notFound();
  return (
    <Card className="max-w-4xl">
      <CardBody className="p-5">
        <CustomerForm readOnly={!s.permissions.has("customers.manage")} initial={c} />
      </CardBody>
    </Card>
  );
}
