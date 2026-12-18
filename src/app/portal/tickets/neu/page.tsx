import { portalCategories } from "@/lib/data/portal";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { NewTicketForm } from "@/components/portal/forms";

export const metadata = { title: "Neues Ticket" };

export default async function NewPortalTicket() {
  const categories = await portalCategories();
  return (
    <div className="mx-auto max-w-2xl">
      <Card><CardHeader title="Neues Ticket" description="Wir bestätigen den Eingang und melden uns gemäss Ihrer Servicevereinbarung." /><CardBody><NewTicketForm categories={categories} /></CardBody></Card>
    </div>
  );
}
