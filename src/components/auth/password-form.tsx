"use client";
import { useActionState } from "react";
import { changePassword } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";

export function PasswordForm({ stay }: { stay?: boolean }) {
  const [state, action, pending] = useActionState(changePassword, undefined);
  return (
    <form action={action} className="space-y-3">
      {stay && <input type="hidden" name="stay" value="1" />}
      <Field label="Neues Passwort" hint="Mindestens 12 Zeichen mit Gross- und Kleinbuchstaben sowie einer Ziffer.">
        <Input name="password" type="password" autoComplete="new-password" required />
      </Field>
      <Field label="Passwort bestätigen">
        <Input name="confirm" type="password" autoComplete="new-password" required />
      </Field>
      {state?.error && <p className="text-sm text-[var(--tone-red-fg)]">{state.error}</p>}
      {state?.ok && <p className="text-sm text-[var(--tone-green-fg)]">Das Passwort wurde geändert.</p>}
      <Button type="submit" variant="primary" disabled={pending}>Passwort speichern</Button>
    </form>
  );
}
