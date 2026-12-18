import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata = { title: "Kein Zugriff" };

export default function NoAccess() {
  return (
    <AuthShell>
      <div className="space-y-3 text-center">
        <ShieldAlert className="mx-auto size-8 text-subtle" />
        <h1 className="text-base font-semibold">Kein Zugriff</h1>
        <p className="text-sm text-subtle">Für diesen Bereich fehlt die Berechtigung oder das Konto ist noch nicht freigegeben.</p>
        <div className="flex justify-center gap-3 pt-2 text-sm">
          <Link href="/" className="font-medium text-brand hover:underline">Zur Startseite</Link>
          <form action="/abmelden" method="post"><button className="text-muted hover:underline">Abmelden</button></form>
        </div>
      </div>
    </AuthShell>
  );
}
