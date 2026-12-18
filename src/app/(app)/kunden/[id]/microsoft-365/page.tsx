import { Lock } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Notice } from "@/components/ui/misc";

export const metadata = { title: "Microsoft 365" };

const PLANNED = [
  ["Benutzer und Lizenzen", "Liste der Benutzerkonten mit zugewiesenen Lizenzen, inaktive Konten und freie Lizenzen."],
  ["Sicherheitsstatus", "MFA-Abdeckung, Secure Score und riskante Anmeldungen."],
  ["Postfächer und Gruppen", "Freigegebene Postfächer, Verteiler, Teams und SharePoint-Sites."],
  ["Domänen", "Verifizierte Domänen und DNS-Status."],
];

export default async function CustomerM365({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("customers.view");
  await params;
  const supabase = await createClient();
  const { data } = await supabase.from("integrations").select("enabled, last_status").eq("key", "microsoft365").maybeSingle();
  return (
    <div className="space-y-5">
      <Notice tone="amber" icon={<Lock className="size-4" />} title={data?.enabled ? "Integration freigegeben, Anbindung noch nicht konfiguriert" : "Integration nicht aktiv"}>
        Die Anbindung an Microsoft 365 (Microsoft Graph, mandantenübergreifend über GDAP) ist vorbereitet, aber nicht aktiviert.
        Sie wird erst nach Ihrer Freigabe, einer Entra-App-Registrierung und der Zustimmung des jeweiligen Kunden eingeschaltet.
        Es werden keine Daten angezeigt oder simuliert.{data?.last_status ? ` Letzter Status: ${data.last_status}.` : ""}
      </Notice>
      <Card>
        <CardHeader title="Geplanter Umfang" description="Nur lesender Zugriff, keine Passwörter oder Geheimnisse in ARCA Hub" />
        <CardBody>
          <ul className="divide-y divide-border">
            {PLANNED.map(([t, d]) => <li key={t} className="flex items-start justify-between gap-4 py-3"><div><p className="text-sm font-medium">{t}</p><p className="text-sm text-muted">{d}</p></div><Badge tone="gray">blockiert</Badge></li>)}
          </ul>
        </CardBody>
      </Card>
    </div>
  );
}
