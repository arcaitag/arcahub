import { notFound } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { devLoginAs } from "@/app/auth/actions";
import { devRoleSwitchEnabled } from "@/lib/env";
import { Notice } from "@/components/ui/misc";

export const metadata = { title: "Rolle wählen (Testumgebung)" };

const USERS = [
  { email: "admin@arca-hub.example", name: "Systemadministrator", role: "Superadministrator" },
  { email: "daniel.wyss@arca-hub.example", name: "Daniel Wyss", role: "Geschäftsleitung" },
  { email: "laura.meier@arca-hub.example", name: "Laura Meier", role: "Teamleiterin" },
  { email: "sam.keller@arca-hub.example", name: "Sam Keller", role: "IT-Mitarbeiter" },
  { email: "robin.frei@arca-hub.example", name: "Robin Frei", role: "IT-Mitarbeiter" },
  { email: "nadia.rossi@arca-hub.example", name: "Nadia Rossi", role: "Buchhaltung" },
  { email: "tim.zuercher@arca-hub.example", name: "Tim Zürcher", role: "Lernender" },
  { email: "marco.bianchi@arca-hub.example", name: "Marco Bianchi", role: "Externer Mitarbeiter (2 Kunden)" },
  { email: "portal.alpenblick@arca-hub.example", name: "Alpenblick Hotel AG", role: "Kundenadministrator (Portal)" },
  { email: "portal.sonnental@arca-hub.example", name: "Praxis Sonnental", role: "Kunde (Portal)" },
  { email: "portal.nova@arca-hub.example", name: "Nova Treuhand GmbH", role: "Kunde (Portal)" },
];

/** Nur in Entwicklungs- und Testumgebungen verfügbar; in Produktion 404. */
export default async function DevRoles({ searchParams }: { searchParams: Promise<{ fehler?: string }> }) {
  if (!devRoleSwitchEnabled()) notFound();
  const sp = await searchParams;
  return (
    <AuthShell>
      <div className="space-y-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Rolle wählen</h1>
          <p className="mt-1 text-sm text-subtle">Testumgebung mit fiktiven Daten. Wechseln Sie frei zwischen den Rollen.</p>
        </div>
        {sp.fehler && <Notice tone="red">Anmeldung als Testbenutzer fehlgeschlagen.</Notice>}
        <div className="-mx-2 divide-y divide-border">
          {USERS.map((u) => (
            <form key={u.email} action={devLoginAs}>
              <input type="hidden" name="email" value={u.email} />
              <button className="flex w-full items-center justify-between rounded-md px-2 py-2 text-left hover:bg-surface-2">
                <span>
                  <span className="block text-sm font-medium">{u.name}</span>
                  <span className="block text-xs text-subtle">{u.role}</span>
                </span>
                <span className="text-xs font-medium text-brand">Anmelden</span>
              </button>
            </form>
          ))}
        </div>
      </div>
    </AuthShell>
  );
}
