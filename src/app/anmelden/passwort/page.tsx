import { AuthShell } from "@/components/auth/auth-shell";
import { PasswordForm } from "@/components/auth/password-form";

export const metadata = { title: "Passwort festlegen" };

export default function SetPasswordPage() {
  return (
    <AuthShell>
      <div className="space-y-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Eigenes Passwort festlegen</h1>
          <p className="mt-1 text-sm text-subtle">Bitte ersetzen Sie das Initialpasswort durch ein persönliches Passwort.</p>
        </div>
        <PasswordForm />
      </div>
    </AuthShell>
  );
}
