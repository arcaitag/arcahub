"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Upload, FileDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/sheet";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { importAssetsCsv } from "@/lib/actions/assets";
import { lookupCustomers } from "@/lib/actions/lookups";

const TEMPLATE = "Bezeichnung;Kategorie;Status;Hersteller;Modell;Seriennummer;Benutzer;Betriebssystem;IP-Adresse;MAC-Adresse;VLAN;Kaufdatum;Garantie bis;Lieferant;Standort;Notizen\r\nMUS-PC-001;Computer;In Betrieb;HP;EliteDesk 800 G9;CZC1234567;Anna Muster;Windows 11 Pro;10.10.20.21;00:11:22:33:44:55;20;01.03.2025;01.03.2028;Brack;Hauptsitz;\r\n";

export function ImportAssetsButton({ customerId }: { customerId?: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [customers, setCustomers] = React.useState<ComboOption[]>([]);
  const [cid, setCid] = React.useState<string | null>(customerId ?? null);
  const [csv, setCsv] = React.useState<{ name: string; text: string } | null>(null);
  const [check, setCheck] = React.useState<{ valid: number; errors: { line: number; error: string }[] } | null>(null);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => { if (open && !customerId && !customers.length) lookupCustomers().then(setCustomers); }, [open, customerId, customers.length]);
  const reset = () => { setCsv(null); setCheck(null); };

  const validate = async (text: string) => {
    if (!cid) return;
    setBusy(true);
    const r = await importAssetsCsv(cid, text, true);
    setBusy(false);
    if (!r.ok) { toast.error(r.error); setCheck(null); return; }
    setCheck(r.data!);
  };

  return (
    <>
      <Button onClick={() => { reset(); setOpen(true); }}><Upload /> CSV-Import</Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Geräte aus CSV importieren"
        description="Trennzeichen Semikolon oder Komma, erste Zeile mit Spaltennamen. Die Datei wird vor dem Import vollständig geprüft."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Abbrechen</Button>
            <Button
              variant="primary"
              disabled={!check || check.errors.length > 0 || check.valid === 0 || busy}
              onClick={async () => {
                setBusy(true);
                const r = await importAssetsCsv(cid!, csv!.text, false);
                setBusy(false);
                if (!r.ok) return toast.error(r.error);
                toast.success(`${r.data?.created} Geräte importiert`);
                setOpen(false);
                router.refresh();
              }}
            >
              {check?.valid ? `${check.valid} Geräte importieren` : "Importieren"}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          {!customerId && <Combo options={customers} value={cid} onChange={(v) => { setCid(v); reset(); }} placeholder="Kunde wählen" />}
          <label className="flex cursor-pointer flex-col items-center gap-1 rounded-md border border-dashed border-border-strong px-4 py-6 text-center hover:bg-surface-2">
            <Upload className="size-5 text-subtle" />
            <span className="font-medium">{csv ? csv.name : "CSV-Datei wählen"}</span>
            <span className="text-xs text-subtle">max. 2000 Zeilen, 2 MB</span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              disabled={!cid}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                if (f.size > 2_000_000) return toast.error("Datei zu gross");
                const text = await f.text();
                setCsv({ name: f.name, text });
                validate(text);
              }}
            />
          </label>
          <a className="inline-flex items-center gap-1.5 text-xs font-medium text-brand hover:underline" href={`data:text/csv;charset=utf-8,${encodeURIComponent("\uFEFF" + TEMPLATE)}`} download="inventar-vorlage.csv">
            <FileDown className="size-3.5" /> Vorlage herunterladen
          </a>
          {busy && <p className="text-subtle">Wird geprüft …</p>}
          {check && (
            check.errors.length ? (
              <div className="rounded-md bg-[var(--tone-red-bg)] px-3 py-2 text-[var(--tone-red-fg)]">
                <p className="font-medium">{check.errors.length} fehlerhafte Zeilen. Bitte korrigieren und erneut hochladen.</p>
                <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5 text-xs">
                  {check.errors.map((e) => <li key={e.line}>Zeile {e.line}: {e.error}</li>)}
                </ul>
              </div>
            ) : (
              <p className="rounded-md bg-[var(--tone-green-bg)] px-3 py-2 text-[var(--tone-green-fg)]">{check.valid} Zeilen gültig und bereit zum Import.</p>
            )
          )}
        </div>
      </Modal>
    </>
  );
}
