import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";
import { getSession } from "@/lib/auth";
import { devRoleSwitchEnabled } from "@/lib/env";

export const metadata = { title: "Anmelden" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ weiter?: string; fehler?: string }> }) {
  const sp = await searchParams;
  const session = await getSession();
  if (session?.isActive && session.mfaOk) redirect(session.kind === "customer" ? "/portal" : "/");
  const next = sp.weiter && sp.weiter.startsWith("/") && !sp.weiter.startsWith("//") ? sp.weiter : "/";
  return (
    <AuthShell
      footer={
        devRoleSwitchEnabled() ? (
          <Link href="/dev/rollen" className="font-medium text-brand hover:underline">
            Testumgebung: Rolle wählen
          </Link>
        ) : (
          "Kundinnen und Kunden erhalten ihre Zugangsdaten von der Arca-IT."
        )
      }
    >
      <LoginForm next={next} ssoError={sp.fehler === "sso"} />
    </AuthShell>
  );
}
