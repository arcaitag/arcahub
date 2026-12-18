import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getDocument } from "@/lib/data/docs";
import { ArcaLogo } from "@/components/app/logo";
import { PrintBody, PrintButton } from "@/components/docs/print-view";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { DOC_STATUS } from "@/lib/labels";
import type { TNode } from "@/lib/tiptap-schema";

export const metadata = { title: "Druckansicht" };

export default async function PrintDoc({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff(["docs.view", "kb.view"]);
  const r = await getDocument((await params).id);
  if (!r) notFound();
  const { doc, path } = r;
  if (!s.permissions.has(doc.space === "kb" ? "kb.view" : "docs.view")) notFound();
  return (
    <div className="min-h-screen bg-surface-2 print:bg-white">
      <div className="no-print sticky top-0 z-10 flex items-center justify-between border-b border-border bg-surface px-6 py-3">
        <span className="text-sm text-muted">Druckansicht</span>
        <PrintButton />
      </div>
      <article className="mx-auto my-8 max-w-[800px] bg-white px-14 py-12 shadow-md print:my-0 print:max-w-none print:px-0 print:py-0 print:shadow-none">
        <header className="mb-8 flex items-start justify-between border-b-2 border-[#AB2626] pb-4">
          <ArcaLogo className="h-[22px] w-auto text-[#AB2626]" />
          <div className="text-right text-[11px] leading-5 text-[#555]">
            <div>Arca-IT AG · Bern</div>
            <div>Erstellt am {fmtDate(new Date().toISOString())}</div>
          </div>
        </header>
        <p className="text-xs uppercase tracking-[0.08em] text-[#777]">
          {doc.space === "kb" ? "Wissensdatenbank" : doc.customers?.name}
          {path.length > 0 && ` · ${path.map((f) => f.name).join(" / ")}`}
        </p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-[-0.01em] text-[#111]">{doc.title}</h1>
        <p className="mb-8 mt-2 text-xs text-[#666]">
          Version {doc.version} · Stand {fmtDateTime(doc.updated_at)}
          {doc.editor?.full_name && ` · ${doc.editor.full_name}`} · {DOC_STATUS[doc.status]?.label}
        </p>
        <div className="print-doc">
          <PrintBody content={(doc.content ?? { type: "doc", content: [] }) as TNode} />
        </div>
        <footer className="mt-12 border-t border-[#ddd] pt-3 text-[10px] text-[#888]">
          Vertraulich. Dieses Dokument enthält keine Zugangsdaten; Passwörter sind ausschliesslich im Passwortmanager hinterlegt.
        </footer>
      </article>
    </div>
  );
}
