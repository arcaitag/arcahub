import { notFound } from "next/navigation";
import type { Session } from "@/lib/auth";
import { getDocument } from "@/lib/data/docs";
import { DocumentView } from "@/components/docs/document-view";
import { PageHeader } from "@/components/app/page-header";
import type { TNode } from "@/lib/tiptap-schema";

export async function DocumentPage({ id, session, space }: { id: string; session: Session; space: "customer" | "kb" }) {
  const r = await getDocument(id);
  if (!r || r.doc.space !== space) notFound();
  const { doc, links, backlinks, versions, favorite, path, folders } = r;
  const p = session.permissions;
  const crumbs =
    space === "kb"
      ? [{ href: "/wissen", label: "Wissensdatenbank" }, ...path.map((f) => ({ href: `/wissen?ordner=${f.id}`, label: f.name }))]
      : [
          { href: "/dokumentation", label: "Dokumentation" },
          ...(doc.customers ? [{ href: `/kunden/${doc.customers.id}/dokumentation`, label: doc.customers.name }] : []),
          ...path.map((f) => ({ href: `/kunden/${doc.customer_id}/dokumentation?ordner=${f.id}`, label: f.name })),
        ];
  const canEdit = p.has(space === "kb" ? "kb.edit" : "docs.edit");
  return (
    <>
      <PageHeader crumbs={crumbs} title={<span className="sr-only">{doc.title}</span>} className="mb-2" />
      <DocumentView
        doc={{ ...doc, content: (doc.content ?? { type: "doc", content: [] }) as TNode, creator: doc.creator?.full_name ?? null, editor: doc.editor?.full_name ?? null }}
        links={links}
        backlinks={backlinks}
        versions={versions.map((v) => ({ ...v, author: v.author?.full_name ?? null }))}
        favorite={favorite}
        folders={folders}
        canEdit={canEdit}
        canShare={space === "customer" && p.has("docs.edit")}
      />
    </>
  );
}
