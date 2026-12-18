"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FlaskConical, Loader2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, Modal } from "@/components/ui/sheet";
import { Field, Input, Textarea, Select } from "@/components/ui/input";
import { Combo, type ComboOption } from "@/components/ui/combo";
import { assignInboundEmail, ignoreInboundEmail, simulateInboundEmail } from "@/lib/actions/tickets";
import { lookupCustomerRelations, lookupCustomers } from "@/lib/actions/lookups";
import { fmtDateTime } from "@/lib/format";

type M = { id: string; from_address: string; from_name: string | null; subject: string; body_text: string; received_at: string; status_reason: string | null };

export function InboxItem({ m }: { m: M }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [customers, setCustomers] = React.useState<ComboOption[]>([]);
  const [customer, setCustomer] = React.useState<string | null>(null);
  const [rel, setRel] = React.useState<Awaited<ReturnType<typeof lookupCustomerRelations>> | null>(null);
  const [contact, setContact] = React.useState<string | null>(null);
  const [ticket, setTicket] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) lookupCustomers().then(setCustomers);
  }, [open]);
  React.useEffect(() => {
    setRel(null);
    setContact(null);
    setTicket(null);
    if (customer) lookupCustomerRelations(customer).then(setRel);
  }, [customer]);

  return (
    <li className="px-4 py-3">
      <div className="flex flex-col gap-3 md:flex-row md:items-start">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-surface-3 text-subtle">
          <Mail className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{m.subject || "(kein Betreff)"}</p>
          <p className="text-xs text-subtle">
            {m.from_name ? `${m.from_name} <${m.from_address}>` : m.from_address} · {fmtDateTime(m.received_at)}
          </p>
          <p className="mt-1.5 line-clamp-3 whitespace-pre-wrap text-sm text-muted">{m.body_text}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={async () => {
              const r = await ignoreInboundEmail(m.id);
              if (!r.ok) return toast.error(r.error);
              toast.success("Ignoriert");
              router.refresh();
            }}
          >
            Ignorieren
          </Button>
          <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
            Zuordnen
          </Button>
        </div>
      </div>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="E-Mail zuordnen"
        description="Ohne bestehendes Ticket wird ein neues Ticket für den Kunden erstellt."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Abbrechen
            </Button>
            <Button
              variant="primary"
              disabled={!customer || busy}
              onClick={async () => {
                setBusy(true);
                const r = await assignInboundEmail(m.id, customer!, contact, ticket);
                setBusy(false);
                if (!r.ok) return toast.error(r.error);
                toast.success(r.data?.number ? `Zugeordnet zu ARCA-${r.data.number}` : "Zugeordnet");
                setOpen(false);
                router.refresh();
              }}
            >
              {busy && <Loader2 className="animate-spin" />} Zuordnen
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Kunde">
            <Combo options={customers} value={customer} onChange={setCustomer} placeholder="Kunde wählen" />
          </Field>
          <Field label="Ansprechpartner (optional)">
            <Combo options={rel?.contacts ?? []} value={contact} onChange={setContact} disabled={!customer} placeholder="Keiner" />
          </Field>
          <Field label="An bestehendes Ticket anhängen (optional)">
            <Combo options={rel?.tickets ?? []} value={ticket} onChange={setTicket} disabled={!customer} placeholder="Neues Ticket erstellen" />
          </Field>
        </div>
      </Modal>
    </li>
  );
}

export function SimulateEmailButton() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<Record<string, unknown> | null>(null);
  const formRef = React.useRef<HTMLFormElement>(null);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <FlaskConical /> E-Mail simulieren
      </Button>
      <Sheet
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setResult(null);
        }}
        title="Eingehende E-Mail simulieren"
        description="Durchläuft dieselbe serverseitige Verarbeitung wie eine echte E-Mail aus Microsoft 365."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Schliessen
            </Button>
            <Button variant="primary" disabled={busy} onClick={() => formRef.current?.requestSubmit()}>
              {busy && <Loader2 className="animate-spin" />} Simulieren
            </Button>
          </>
        }
      >
        <form
          ref={formRef}
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            setBusy(true);
            const r = await simulateInboundEmail({
              from_address: String(fd.get("from")), from_name: String(fd.get("name") || ""), subject: String(fd.get("subject")),
              body_text: String(fd.get("body") || ""), auto_submitted: String(fd.get("auto") || "") || undefined,
            });
            setBusy(false);
            if (!r.ok) return toast.error(r.error);
            setResult(r.data!.result);
            router.refresh();
          }}
        >
          <Field label="Absender" hint="Bekannte Kontakte und Domänen der Beispielkunden werden automatisch zugeordnet, z. B. empfang@alpenblick-hotel.example">
            <Input name="from" type="email" required placeholder="name@firma.example" />
          </Field>
          <Field label="Name">
            <Input name="name" placeholder="optional" />
          </Field>
          <Field label="Betreff" hint="Mit [ARCA-1003] im Betreff wird die E-Mail dem bestehenden Ticket angehängt, falls Absender und Kunde passen.">
            <Input name="subject" required />
          </Field>
          <Field label="Nachricht">
            <Textarea name="body" rows={6} />
          </Field>
          <Field label="Kopfzeile Auto-Submitted" hint="Zum Test der Erkennung automatischer Antworten">
            <Select name="auto" defaultValue="">
              <option value="">keine (normale E-Mail)</option>
              <option value="auto-replied">auto-replied (Abwesenheitsnotiz)</option>
              <option value="auto-generated">auto-generated</option>
            </Select>
          </Field>
        </form>
        {result && (
          <div className="mt-5 rounded-md border border-border bg-surface-2 p-3 text-sm">
            <p className="font-medium">Ergebnis</p>
            <dl className="mt-2 grid grid-cols-[120px_1fr] gap-1 text-xs">
              {Object.entries(result).map(([k, v]) => (
                <React.Fragment key={k}>
                  <dt className="text-subtle">{k}</dt>
                  <dd className="break-all">{String(v)}</dd>
                </React.Fragment>
              ))}
            </dl>
            {typeof result.ticket_number === "number" && (
              <Button asChild size="sm" className="mt-3">
                <a href={`/tickets/${result.ticket_number}`}>Ticket ARCA-{String(result.ticket_number)} öffnen</a>
              </Button>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}
