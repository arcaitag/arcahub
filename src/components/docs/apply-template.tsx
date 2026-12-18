"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LayoutTemplate } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/sheet";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { applyFolderTemplate } from "@/lib/actions/docs";
import { lookupFolderTemplates } from "@/lib/actions/customers";

export function ApplyTemplateButton({ customerId, variant = "secondary" }: { customerId: string; variant?: "secondary" | "primary" }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [opts, setOpts] = React.useState<ComboOption[]>([]);
  const [tpl, setTpl] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => { if (open && !opts.length) lookupFolderTemplates().then(setOpts); }, [open, opts.length]);
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}><LayoutTemplate /> Ordnervorlage anwenden</Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Ordnervorlage anwenden"
        description="Fehlende Ordner und Pflichtdokumente aus der Vorlage werden ergänzt. Bestehende Ordner bleiben unverändert."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Abbrechen</Button>
            <Button variant="primary" disabled={!tpl || busy} onClick={async () => {
              setBusy(true);
              const r = await applyFolderTemplate(customerId, tpl!);
              setBusy(false);
              if (!r.ok) return toast.error(r.error);
              toast.success("Vorlage angewendet");
              setOpen(false);
              router.refresh();
            }}>Anwenden</Button>
          </>
        }
      >
        <Combo options={opts} value={tpl} onChange={setTpl} placeholder="Vorlage wählen" />
      </Modal>
    </>
  );
}
