"use client";
import { Printer } from "lucide-react";
import { DocEditor } from "@/components/docs/editor";
import { Button } from "@/components/ui/button";
import type { TNode } from "@/lib/tiptap-schema";

export function PrintBody({ content }: { content: TNode }) {
  return <DocEditor content={content} editable={false} />;
}

export function PrintButton() {
  return (
    <Button variant="primary" onClick={() => window.print()}>
      <Printer /> Drucken oder als PDF speichern
    </Button>
  );
}
