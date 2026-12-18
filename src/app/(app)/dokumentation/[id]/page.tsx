import { requireStaff } from "@/lib/auth";
import { DocumentPage } from "@/components/docs/document-page";

export const metadata = { title: "Dokument" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff("docs.view");
  return <DocumentPage id={(await params).id} session={s} space="customer" />;
}
