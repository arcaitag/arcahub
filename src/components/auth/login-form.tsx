"use client";
import { useActionState } from "react";
import { signIn, signInWithMicrosoft } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/misc";

function MicrosoftMark() {
  return (
    <svg viewBox="0 0 21 21" className="size-4" aria-hidden>
      <rect x="1" y="1" width="9" height="9" fill="#f25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
      <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
      <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
    </svg>
  );
}

export function LoginForm({ next, ssoError }: { next: string; ssoError?: boolean }) {
  const [state, action, pending] = useActionState(signIn, undefined);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">Anmelden</h1>
        <p className="mt-1 text-sm text-subtle">Mitarbeitende melden sich mit ihrem Microsoft-Konto an.</p>
      </div>
      {ssoError && <Notice tone="amber">Die Microsoft-Anmeldung ist noch nicht eingerichtet oder wurde abgebrochen.</Notice>}
      <form action={signInWithMicrosoft}>
        <input type="hidden" name="weiter" value={next} />
        <Button type="submit" size="lg" className="w-full">
          <MicrosoftMark /> Mit Microsoft anmelden
        </Button>
      </form>
      <div className="flex items-center gap-3 text-xs text-subtle">
        <span className="h-px flex-1 bg-border" /> oder mit E-Mail <span className="h-px flex-1 bg-border" />
      </div>
      <form action={action} className="space-y-3">
        <input type="hidden" name="weiter" value={next} />
        <Field label="E-Mail" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="username" required defaultValue={state?.data?.email} />
        </Field>
        <Field label="Passwort" htmlFor="password">
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </Field>
        {state?.error && <p className="text-sm text-[var(--tone-red-fg)]">{state.error}</p>}
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending}>
          {pending ? "Anmeldung …" : "Anmelden"}
        </Button>
      </form>
    </div>
  );
}
