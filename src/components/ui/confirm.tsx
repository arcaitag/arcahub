"use client";
import * as React from "react";
import { Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";

/** Bestätigungsdialog statt Browser-confirm(). */
export function ConfirmDialog({
  trigger, title, description, confirmLabel = "Bestätigen", destructive, onConfirm, open, onOpenChange, children,
}: {
  trigger?: React.ReactNode; title: string; description?: React.ReactNode; confirmLabel?: string; destructive?: boolean;
  onConfirm: () => Promise<unknown> | unknown; open?: boolean; onOpenChange?: (o: boolean) => void; children?: React.ReactNode;
}) {
  const [inner, setInner] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const isOpen = open ?? inner;
  const set = onOpenChange ?? setInner;
  return (
    <Modal
      open={isOpen}
      onOpenChange={set}
      trigger={trigger}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="ghost" onClick={() => set(false)} disabled={busy}>
            Abbrechen
          </Button>
          <Button
            variant={destructive ? "danger" : "primary"}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
                set(false);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy && <Loader2 className="animate-spin" />}
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}
