import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ReplyTemplates } from "@/components/admin/misc";

export const metadata = { title: "Vorlagen" };
const KIND: Record<string, string> = { dokument: "Dokumentvorlage", ordner: "Ordnerstruktur", checkliste: "Checkliste" };

export default async function Templates() {
  await requireStaff("admin.templates");
  const supabase = await createClient();
  const [{ data: replies }, { data: docs }] = await Promise.all([
    supabase.from("reply_templates").select("id, name, body, is_internal").order("name"),
    supabase.from("doc_templates").select("id, kind, name, description, requirements").order("sort"),
  ]);
  return (
    <>
      <PageHeader title="Vorlagen" description="Antwortvorlagen für Tickets sowie Vorlagen für die Kundendokumentation" />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="overflow-hidden"><CardHeader title="Antwortvorlagen" description="In Tickets über «Vorlage einfügen» verfügbar" /><ReplyTemplates templates={replies ?? []} /></Card>
        <Card className="overflow-hidden">
          <CardHeader title="Dokumentationsvorlagen" description="Werden bei einem Kunden unter Dokumentation über «Vorlage anwenden» bzw. beim Erstellen eines Dokuments genutzt" />
          <ul className="divide-y divide-border">
            {(docs ?? []).map((d) => (
              <li key={d.id} className="px-4 py-3">
                <p className="text-sm font-medium">{d.name} <Badge tone="gray" className="ml-1">{KIND[d.kind] ?? d.kind}</Badge></p>
                {d.description && <p className="text-sm text-muted">{d.description}</p>}
                {Array.isArray(d.requirements) && d.requirements.length > 0 && <p className="mt-1 text-xs text-subtle">{d.requirements.length} Pflichtdokumente</p>}
              </li>
            ))}
          </ul>
          <p className="border-t border-border px-4 py-3 text-xs text-subtle">Anwenden unter <Link href="/kunden" className="hover:text-brand">Kunden</Link> › Dokumentation. Vorlagen enthalten nie Zugangsdaten.</p>
        </Card>
      </div>
    </>
  );
}
