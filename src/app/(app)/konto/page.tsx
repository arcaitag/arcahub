import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DescList } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { MfaEnrollForm } from "@/components/auth/mfa-forms";
import { PasswordForm } from "@/components/auth/password-form";

export const metadata = { title: "Konto und Sicherheit" };

export default async function AccountPage() {
  const s = await requireStaff();
  const supabase = await createClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const verified = (factors?.totp ?? []).filter((f) => f.status === "verified");
  return (
    <div className="max-w-3xl">
      <PageHeader title="Konto und Sicherheit" description="Persönliche Angaben, Anmeldung und zweiter Faktor" />
      <div className="space-y-5">
        <Card>
          <CardHeader title="Profil" />
          <CardBody>
            <DescList
              items={[
                { label: "Name", value: s.fullName },
                { label: "E-Mail", value: s.email },
                { label: "Funktion", value: s.jobTitle ?? "–" },
                { label: "Rolle", value: s.roleName ?? "–" },
              ]}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader
            title="Zwei-Faktor-Authentifizierung"
            description="Schützt das Konto zusätzlich mit einer Authentifizierungs-App (TOTP)."
            actions={verified.length ? <Badge tone="green" dot>Aktiv</Badge> : <Badge tone="amber" dot>Nicht eingerichtet</Badge>}
          />
          <CardBody>
            {verified.length ? (
              <p className="text-sm text-muted">Ein Authentifikator ist registriert. Bei jeder Anmeldung mit Passwort wird ein Code verlangt. Anmeldungen über Microsoft (Entra ID) nutzen die MFA von Microsoft.</p>
            ) : (
              <MfaEnrollForm />
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Passwort ändern" description="Mindestens 12 Zeichen mit Gross- und Kleinbuchstaben sowie einer Ziffer." />
          <CardBody>
            <PasswordForm stay />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
