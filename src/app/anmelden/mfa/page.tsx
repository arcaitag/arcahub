import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { MfaEnrollForm, MfaVerifyForm } from "@/components/auth/mfa-forms";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Zwei-Faktor-Bestätigung" };

export default async function MfaPage({ searchParams }: { searchParams: Promise<{ weiter?: string }> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/anmelden");
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const hasFactor = (factors?.totp ?? []).some((f) => f.status === "verified");
  const next = sp.weiter?.startsWith("/") && !sp.weiter.startsWith("//") ? sp.weiter : "/";
  return (
    <AuthShell footer={<form action="/abmelden" method="post"><button className="hover:underline">Abmelden</button></form>}>
      {hasFactor ? (
        <MfaVerifyForm next={next} />
      ) : (
        <div className="space-y-4">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Zwei-Faktor-Authentifizierung einrichten</h1>
            <p className="mt-1 text-sm text-subtle">Für dieses Konto ist ein zweiter Faktor vorgeschrieben.</p>
          </div>
          <MfaEnrollForm />
          <a href={next} className="block text-sm font-medium text-brand hover:underline">Weiter zur Anwendung</a>
        </div>
      )}
    </AuthShell>
  );
}
