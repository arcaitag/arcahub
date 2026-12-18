import Link from "next/link";
import { BookOpen, FileText } from "lucide-react";
import { portalDocuments } from "@/lib/data/portal";
import { Card } from "@/components/ui/card";
import { fmtDate } from "@/lib/format";

export const metadata = { title: "Dokumente" };

export default async function PortalDocs({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").slice(0, 200);
  const docs = await portalDocuments(q);
  const own = docs.filter((d) => d.space === "customer");
  const kb = docs.filter((d) => d.space === "kb");
  const List = ({ items, icon }: { items: typeof docs; icon: React.ReactNode }) => (
    <ul className="divide-y divide-border">{items.map((d) => <li key={d.id}><Link href={`/portal/dokumente/${d.id}`} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-surface-2">{icon}<span className="flex-1">{d.title}{d.folder_name && <span className="ml-2 text-xs text-subtle">{d.folder_name}</span>}</span><span className="text-xs text-subtle">{fmtDate(d.updated_at)}</span></Link></li>)}
      {!items.length && <li className="px-4 py-8 text-center text-sm text-subtle">Keine Dokumente</li>}</ul>
  );
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3"><h1 className="text-xl font-semibold">Dokumente</h1><form className="ml-auto"><input name="q" defaultValue={q} placeholder="Suchen" className="h-8 w-64 rounded-md border border-border bg-surface px-2.5 text-sm" /></form></div>
      <p className="mb-4 text-sm text-muted">Für Sie freigegebene Dokumentation und Anleitungen. Zugangsdaten erhalten Sie nie über das Portal.</p>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="overflow-hidden"><div className="border-b border-border px-4 py-3 text-sm font-semibold">Ihre Dokumentation</div><List items={own} icon={<FileText className="size-4 text-subtle" />} /></Card>
        <Card className="overflow-hidden"><div className="border-b border-border px-4 py-3 text-sm font-semibold">Anleitungen</div><List items={kb} icon={<BookOpen className="size-4 text-subtle" />} /></Card>
      </div>
    </>
  );
}
