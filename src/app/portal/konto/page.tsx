import { requireCustomer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { portalContext } from "@/lib/data/portal";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DescList } from "@/components/ui/misc";
import { MfaEnrollForm } from "@/components/auth/mfa-forms";
import { PasswordForm } from "@/components/auth/password-form";

export const metadata = { title: "Konto" };

export default async function PortalAccount() {
  const s = await requireCustomer();
  const ctx = await portalContext();
  const supabase = await createClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const verified = (factors?.totp ?? []).filter((f) => f.status === "verified");
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-xl font-semibold">Konto</h1>
      <Card><CardHeader title="Profil" /><CardBody><DescList items={[{ label: "Name", value: s.fullName }, { label: "E-Mail", value: s.email }, { label: "Firma", value: ctx?.customer_name ?? "–" }, { label: "Berechtigung", value: ctx?.is_company_admin ? "Alle Tickets der Firma" : "Eigene Tickets" }]} /></CardBody></Card>
      <Card><CardHeader title="Zwei-Faktor-Authentifizierung" actions={verified.length ? <Badge tone="green" dot>Aktiv</Badge> : <Badge tone="amber" dot>Nicht eingerichtet</Badge>} /><CardBody>{verified.length ? <p className="text-sm text-muted">Ein Authentifikator ist registriert.</p> : <MfaEnrollForm />}</CardBody></Card>
      <Card><CardHeader title="Passwort ändern" description="Mindestens 12 Zeichen mit Gross- und Kleinbuchstaben sowie einer Ziffer." /><CardBody><PasswordForm stay /></CardBody></Card>
    </div>
  );
}
