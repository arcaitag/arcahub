"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { confirmMfaEnrollment, startMfaEnrollment, verifyMfa } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";

export function MfaVerifyForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(verifyMfa, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="weiter" value={next} />
      <div>
        <h1 className="text-lg font-semibold tracking-tight">Zwei-Faktor-Bestätigung</h1>
        <p className="mt-1 text-sm text-subtle">Code aus der Authentifizierungs-App eingeben.</p>
      </div>
      <Field label="Code">
        <Input name="code" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={7} className="h-10 text-center text-lg tracking-[0.35em] tabular" />
      </Field>
      {state?.error && <p className="text-sm text-[var(--tone-red-fg)]">{state.error}</p>}
      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending}>Bestätigen</Button>
    </form>
  );
}

export function MfaEnrollForm({ onDone }: { onDone?: () => void }) {
  const [enroll, setEnroll] = useState<{ factorId?: string; qr?: string; secret?: string; error?: string } | null>(null);
  const [isPending, start] = useTransition();
  const [state, action, pending] = useActionState(confirmMfaEnrollment, undefined);
  useEffect(() => {
    if (state?.ok) onDone?.();
  }, [state, onDone]);
  if (state?.ok) return <p className="text-sm text-[var(--tone-green-fg)]">Zwei-Faktor-Authentifizierung ist aktiv.</p>;
  if (!enroll)
    return (
      <Button variant="primary" disabled={isPending} onClick={() => start(async () => setEnroll(await startMfaEnrollment()))}>
        Authentifikator einrichten
      </Button>
    );
  if (enroll.error) return <p className="text-sm text-[var(--tone-red-fg)]">{enroll.error}</p>;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="factorId" value={enroll.factorId} />
      <p className="text-sm text-muted">QR-Code mit Microsoft Authenticator oder einer anderen TOTP-App scannen.</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={enroll.qr} alt="QR-Code für die Authentifizierungs-App" className="size-44 rounded-md border border-border bg-white p-2" />
      <p className="break-all font-mono text-xs text-subtle">{enroll.secret}</p>
      <Field label="Bestätigungscode">
        <Input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} className="tabular" />
      </Field>
      {state?.error && <p className="text-sm text-[var(--tone-red-fg)]">{state.error}</p>}
      <Button type="submit" variant="primary" disabled={pending}>Aktivieren</Button>
    </form>
  );
}
