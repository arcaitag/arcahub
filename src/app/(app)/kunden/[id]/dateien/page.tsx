import Link from "next/link";
import { FileText } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/misc";
import { DeleteFileButton, UploadCustomerFiles } from "@/components/customers/files";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Dateien" };
type Row = { id: string; file_name: string; mime_type: string; size_bytes: number; is_internal: boolean; created_at: string; uploaded_by: string | null;
  tickets: { number: number } | null; documents: { id: string; title: string; space: string } | null; assets: { id: string; name: string } | null; contracts: { title: string } | null };

const size = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB`);

export default async function CustomerFiles({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ herkunft?: string }> }) {
  const s = await requireStaff("customers.view");
  const { id } = await params;
  const origin = (await searchParams).herkunft;
  const supabase = await createClient();
  let q = supabase.from("files").select("id, file_name, mime_type, size_bytes, is_internal, created_at, uploaded_by, tickets(number), documents(id, title, space), assets(id, name), contracts(title)").eq("customer_id", id).order("created_at", { ascending: false }).limit(500);
  if (origin === "allgemein") q = q.is("ticket_id", null).is("document_id", null).is("asset_id", null).is("contract_id", null);
  if (origin === "tickets") q = q.not("ticket_id", "is", null);
  if (origin === "dokumentation") q = q.not("document_id", "is", null);
  const [{ data }, { data: staff }] = await Promise.all([q, supabase.rpc("staff_directory")]);
  const rows = (data ?? []) as unknown as Row[];
  const names = new Map(((staff ?? []) as { id: string; full_name: string }[]).map((x) => [x.id, x.full_name]));
  const tabs = [["", "Alle"], ["allgemein", "Allgemein"], ["tickets", "Aus Tickets"], ["dokumentation", "Aus Dokumentation"]];
  return (
    <Card className="overflow-hidden">
      <CardHeader title="Dateien" description="Alle Dateien dieses Kunden. Allgemeine Dateien sind intern und erscheinen nie im Kundenportal. Keine Passwörter oder Zugangsdaten ablegen."
        actions={<UploadCustomerFiles customerId={id} />} />
      <div className="flex gap-1 border-b border-border px-4 py-2">
        {tabs.map(([v, l]) => <Link key={v} href={`/kunden/${id}/dateien${v ? `?herkunft=${v}` : ""}`} className={`rounded-md px-2.5 py-1 text-sm ${(origin ?? "") === v ? "bg-surface-3 font-medium" : "text-muted hover:text-fg"}`}>{l}</Link>)}
      </div>
      {rows.length ? (
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-surface-2 text-left text-xs text-subtle"><tr><th className="px-4 py-2 font-medium">Datei</th><th className="px-4 py-2 font-medium">Herkunft</th><th className="px-4 py-2 font-medium">Hochgeladen</th><th className="px-4 py-2 text-right font-medium">Grösse</th><th className="w-12" /></tr></thead>
          <tbody className="divide-y divide-border">
            {rows.map((f) => (
              <tr key={f.id}>
                <td className="px-4 py-2"><a href={`/api/dateien/${f.id}?download=1`} className="flex items-center gap-2 hover:text-brand"><FileText className="size-4 shrink-0 text-subtle" /><span className="truncate">{f.file_name}</span></a></td>
                <td className="px-4 py-2 text-muted">
                  {f.tickets ? <Link href={`/tickets/${f.tickets.number}`} className="hover:text-brand">Ticket ARCA-{f.tickets.number}</Link>
                    : f.documents ? <Link href={`/${f.documents.space === "kb" ? "wissen" : "dokumentation"}/${f.documents.id}`} className="hover:text-brand">{f.documents.title}</Link>
                    : f.assets ? <Link href={`/inventar/${f.assets.id}`} className="hover:text-brand">{f.assets.name}</Link>
                    : f.contracts ? `Vertrag ${f.contracts.title}` : "Allgemein"}
                  {!f.is_internal && <Badge tone="green" className="ml-2">im Portal</Badge>}
                </td>
                <td className="px-4 py-2 text-muted">{fmtDateTime(f.created_at)}{f.uploaded_by && names.get(f.uploaded_by) ? ` · ${names.get(f.uploaded_by)}` : ""}</td>
                <td className="px-4 py-2 text-right tabular text-muted">{size(f.size_bytes)}</td>
                <td className="px-2">{(f.uploaded_by === s.id || s.permissions.has("customers.manage")) && <DeleteFileButton id={f.id} name={f.file_name} />}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      ) : <EmptyState className="py-12" title="Keine Dateien" description="Dateien aus Tickets und Dokumentation erscheinen automatisch hier." />}
    </Card>
  );
}
