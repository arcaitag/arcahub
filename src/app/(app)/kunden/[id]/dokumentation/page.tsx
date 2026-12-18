import { requireStaff } from "@/lib/auth";
import { getDocsInSpace, getFolders } from "@/lib/data/docs";
import { createClient } from "@/lib/supabase/server";
import { DocExplorer } from "@/components/docs/explorer";
import { RequirementsPanel, type Req } from "@/components/docs/requirements";
import { ApplyTemplateButton } from "@/components/docs/apply-template";
import { Notice } from "@/components/ui/misc";

export const metadata = { title: "Dokumentation" };

export default async function CustomerDocs({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff("docs.view");
  const { id } = await params;
  const supabase = await createClient();
  const [folders, docs, reqs] = await Promise.all([
    getFolders("customer", id),
    getDocsInSpace("customer", id),
    supabase.from("doc_requirement_status").select("id, label, status, document_id, document_title, review_interval_days").eq("customer_id", id).order("sort"),
  ]);
  const canEdit = s.permissions.has("docs.edit");
  const docOptions = docs.filter((d) => !d.linked).map((d) => ({ value: d.id, label: d.title }));
  return (
    <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-3">
        {folders.length === 0 && (
          <Notice tone="blue" title="Noch keine Ordnerstruktur">
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <span>Wenden Sie eine Vorlage an (z. B. Standard KMU oder Arztpraxis) oder legen Sie Ordner manuell an.</span>
              {canEdit && <ApplyTemplateButton customerId={id} variant="primary" />}
            </div>
          </Notice>
        )}
        <DocExplorer space="customer" customerId={id} folders={folders} docs={docs} canEdit={canEdit} docBase="/dokumentation" />
        <p className="text-xs text-subtle">
          Zugangsdaten, Passwörter und geheime Schlüssel gehören nicht in die Dokumentation. Verweisen Sie stattdessen auf den Eintrag im Passwortmanager. Inhalte mit erkennbaren Geheimnissen werden beim Speichern abgelehnt.
        </p>
      </div>
      <div className="space-y-4">
        <RequirementsPanel customerId={id} reqs={(reqs.data ?? []) as Req[]} docOptions={docOptions} canEdit={canEdit} />
        {canEdit && folders.length > 0 && <ApplyTemplateButton customerId={id} />}
      </div>
    </div>
  );
}
