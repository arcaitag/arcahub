import Link from "next/link";
import { notFound } from "next/navigation";
import { portalDocument } from "@/lib/data/portal";
import { Card, CardBody } from "@/components/ui/card";
import { PrintBody } from "@/components/docs/print-view";
import { fmtDateTime } from "@/lib/format";
import type { TNode } from "@/lib/tiptap-schema";

export const metadata = { title: "Dokument" };

export default async function PortalDoc({ params }: { params: Promise<{ id: string }> }) {
  const d = await portalDocument((await params).id);
  if (!d) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <p className="mb-1 text-sm text-subtle"><Link href="/portal/dokumente" className="hover:text-fg">Dokumente</Link> › {d.space === "kb" ? "Anleitung" : "Dokumentation"}</p>
      <h1 className="text-xl font-semibold">{d.title}</h1>
      <p className="mb-5 text-xs text-subtle">Stand {fmtDateTime(d.updated_at)}</p>
      <Card><CardBody className="prose-doc">{d.content ? <PrintBody content={d.content as TNode} /> : <p className="text-sm text-subtle">Kein Inhalt</p>}</CardBody></Card>
    </div>
  );
}
