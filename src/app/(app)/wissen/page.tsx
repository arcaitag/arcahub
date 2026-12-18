import Link from "next/link";
import { Search } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getDocsInSpace, getFolders } from "@/lib/data/docs";
import { searchDocs } from "@/lib/data/doc-overview";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { DocExplorer } from "@/components/docs/explorer";
import { DocHits } from "@/components/docs/search-results";

export const metadata = { title: "Wissensdatenbank" };

export default async function Kb({ searchParams }: { searchParams: Promise<{ q?: string; tag?: string }> }) {
  const s = await requireStaff("kb.view");
  const sp = await searchParams;
  const searching = !!(sp.q?.trim() || sp.tag);
  const [folders, docs, hits] = await Promise.all([
    getFolders("kb", null),
    getDocsInSpace("kb", null),
    searching ? searchDocs({ q: sp.q, tag: sp.tag, bereich: "wissen" }) : Promise.resolve([]),
  ]);
  return (
    <>
      <PageHeader title="Wissensdatenbank" description="Interne Anleitungen, Lösungen und Standards. Artikel lassen sich ohne Kopie in Kundendokumentationen einbinden." />
      <form action="/wissen" className="mb-4 flex items-center gap-2">
        <div className="relative max-w-xl flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input name="q" defaultValue={sp.q} placeholder="Wissensartikel durchsuchen" className="pl-8" aria-label="Wissensdatenbank durchsuchen" />
        </div>
        <Button type="submit">Suchen</Button>
        {searching && <Link href="/wissen" className="text-sm text-muted hover:text-fg">Zurücksetzen</Link>}
      </form>
      {searching ? (
        <Card className="overflow-hidden">
          <CardHeader title={`${hits.length} Treffer`} description={sp.tag ? `Tag: ${sp.tag}` : undefined} />
          {hits.length ? <div className="border-t border-border"><DocHits hits={hits} showCustomer={false} /></div> : <EmptyState icon={<Search />} title="Keine Artikel gefunden" />}
        </Card>
      ) : (
        <DocExplorer space="kb" customerId={null} folders={folders} docs={docs} canEdit={s.permissions.has("kb.edit")} docBase="/wissen" />
      )}
    </>
  );
}
