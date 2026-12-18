"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm";
import { uploadCustomerFiles } from "@/lib/actions/files";
import { deleteFile } from "@/lib/actions/tickets";

export function UploadCustomerFiles({ customerId }: { customerId: string }) {
  const router = useRouter();
  const ref = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);
  return (
    <>
      <input ref={ref} type="file" multiple hidden onChange={async (e) => {
        const list = e.target.files;
        if (!list?.length) return;
        const fd = new FormData();
        for (const f of Array.from(list)) fd.append("files", f);
        setBusy(true);
        const r = await uploadCustomerFiles(customerId, fd);
        setBusy(false);
        e.target.value = "";
        if (!r.ok) return toast.error(r.error);
        toast.success(r.message ?? "Hochgeladen");
        router.refresh();
      }} />
      <Button variant="primary" disabled={busy} onClick={() => ref.current?.click()}><Upload /> {busy ? "Lädt hoch …" : "Dateien hochladen"}</Button>
    </>
  );
}

export function DeleteFileButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  return (
    <ConfirmDialog title="Datei löschen?" description={`«${name}» wird endgültig gelöscht.`} confirmLabel="Löschen" destructive
      trigger={<Button variant="ghost" size="icon-sm" aria-label="Löschen"><Trash2 /></Button>}
      onConfirm={async () => { const r = await deleteFile(id); if (!r.ok) return toast.error(r.error); toast.success("Datei gelöscht"); router.refresh(); }} />
  );
}
