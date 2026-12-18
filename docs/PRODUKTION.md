# ARCA Hub in Betrieb nehmen

ARCA Hub läuft als eigene Subdomain eurer Website, nicht eingebettet in die bestehende Seite. Ein Einbetten (iFrame) würde die Anmeldung und die Sicherheits-Header brechen. Auf der Website genügt ein Link «Kundenportal».

| Adresse | Für wen |
| --- | --- |
| **hub.arca-it.ch** | Mitarbeitende |
| **portal.arca-it.ch** (optional) | Kundinnen und Kunden; die Startseite führt direkt ins Portal. Ohne diese Adresse nutzen Kunden hub.arca-it.ch/portal |

Beides ist dieselbe Anwendung, dieselbe Datenbank in Zürich und dieselben Rechte.

## Wer macht was

| Schritt | Du | Claude |
| --- | --- | --- |
| 1. Supabase Pro | Plan upgraden | |
| 2. Vercel Pro | Plan upgraden | Mailabruf auf alle 5 Minuten stellen |
| 3. Domain | Zwei DNS-Einträge setzen | Domains im Vercel-Projekt hinzufügen, Zertifikat prüfen |
| 4. Anmelde-Adressen | Zwei Felder in Supabase ausfüllen | |
| 5. Microsoft (Entra ID) | Zwei App-Registrierungen, Werte eintragen | Funktion testen |
| 6. Go-live | «Go» geben | Demodaten entfernen, Zugriffsschutz umstellen, prüfen |
| 7. Nach Go-live | Mitarbeitende einladen, MFA einschalten | Kunden importieren (falls Liste vorhanden) |

## 1. Supabase Pro

1. Öffne [Supabase, Billing](https://supabase.com/dashboard/org/hjeoknkccgvkzdjmkofn/billing) und wähle **Upgrade to Pro** (ca. 25 USD pro Monat).
2. Damit erhält ARCA Hub tägliche Backups (7 Tage aufbewahrt) und pausiert nicht mehr nach 7 Tagen Inaktivität.

## 2. Vercel Pro

1. Öffne [Vercel, Team-Einstellungen, Billing](https://vercel.com/teams/arcaitag/settings/billing) und wechsle auf **Pro** (ca. 20 USD pro Monat und Person mit Zugriff).
2. Pro ist für kommerzielle Nutzung vorgeschrieben und erlaubt den Mailabruf alle paar Minuten statt einmal täglich.
3. Gib mir Bescheid, dann stelle ich den Abruf um.

## 3. Domain

Ich füge zuerst die Domains im Vercel-Projekt hinzu. Vercel zeigt danach genau den Wert an, den du einträgst. In der Regel ist es dieser:

| Typ | Name | Wert |
| --- | --- | --- |
| CNAME | hub | `cname.vercel-dns.com` |
| CNAME | portal | `cname.vercel-dns.com` |

Eintragen beim DNS-Anbieter von arca-it.ch (deine anderen Domains liegen bei Hoststar). Die Website www.arca-it.ch bleibt unverändert. Das HTTPS-Zertifikat stellt Vercel automatisch aus, sobald der Eintrag aktiv ist (meist innert Minuten).

## 4. Anmelde-Adressen in Supabase

In [Supabase, Auth, URL Configuration](https://supabase.com/dashboard/project/wpnluhogpithznvphxwr/auth/url-configuration):

| Feld | Wert |
| --- | --- |
| Site URL | `https://hub.arca-it.ch` |
| Redirect URLs | `https://hub.arca-it.ch/**` und `https://portal.arca-it.ch/**` |

**Empfohlen:** Unter [Auth, SMTP](https://supabase.com/dashboard/project/wpnluhogpithznvphxwr/auth/smtp) einen eigenen Mailversand hinterlegen, damit E-Mails zum Zurücksetzen des Passworts von einer arca-it.ch-Adresse kommen. Der eingebaute Versand ist auf wenige Mails pro Stunde begrenzt.

## 5. Microsoft (Entra ID)

Zwei getrennte App-Registrierungen, damit die Anmeldung nie Zugriff auf Postfächer hat.

### 5a. Anmeldung mit Microsoft (SSO)

1. Öffne [Entra ID, App-Registrierungen](https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade) und wähle **Neue Registrierung**:
   - Name: `ARCA Hub Anmeldung`
   - Kontotyp: *Nur Konten in diesem Organisationsverzeichnis*
   - Umleitungs-URI (Web): `https://wpnluhogpithznvphxwr.supabase.co/auth/v1/callback`
2. Erstelle unter **Zertifikate & Geheimnisse** einen neuen geheimen Clientschlüssel (24 Monate) und kopiere den **Wert**.
3. Unter **API-Berechtigungen** genügen die delegierten Rechte `openid`, `email` und `profile`.
4. Trage in [Supabase, Auth, Providers, Azure](https://supabase.com/dashboard/project/wpnluhogpithznvphxwr/auth/providers) ein:
   - Application (client) ID
   - den Schlüsselwert
   - Azure Tenant URL `https://login.microsoftonline.com/<Verzeichnis-ID>`
   - danach **Enable** wählen.
5. In ARCA Hub unter Administration > Einstellungen > Allgemein ist `arca-it.ch` als SSO-Domäne eingetragen. Neue Microsoft-Konten warten dort auf deine Freigabe, bevor sie etwas sehen.

### 5b. Supportpostfach support@arca-it.ch

1. Lege eine neue Registrierung an: Name `ARCA Hub Postfach`, Kontotyp wie oben, keine Umleitungs-URI.
2. Füge unter **API-Berechtigungen** die *Anwendungsberechtigungen* `Mail.ReadWrite` und `Mail.Send` hinzu und erteile die **Administratorzustimmung**.
3. Beschränke die App auf das Supportpostfach, sonst dürfte sie jedes Postfach lesen. Führe dazu in Exchange Online PowerShell aus:

   ```powershell
   New-ApplicationAccessPolicy -AppId <Client-ID> -PolicyScopeGroupId support@arca-it.ch -AccessRight RestrictAccess -Description "ARCA Hub nur Supportpostfach"
   ```

4. Erstelle einen geheimen Clientschlüssel und kopiere den Wert.
5. Trage in [Vercel, arca-hub, Environment Variables](https://vercel.com/arcaitag/arca-hub/settings/environment-variables) für *Production* folgende Werte ein, jeweils als **Sensitive**. Ich darf dort keine Variablen setzen, und Geheimnisse gehören ohnehin nur in deine Hände.

   | Name | Wert |
   | --- | --- |
   | `GRAPH_TENANT_ID` | Verzeichnis-ID (Mandant) |
   | `GRAPH_CLIENT_ID` | Client-ID der Registrierung «ARCA Hub Postfach» |
   | `GRAPH_CLIENT_SECRET` | Schlüsselwert aus Punkt 4 |
   | `SUPABASE_SECRET_KEY` | aus [Supabase, API Keys](https://supabase.com/dashboard/project/wpnluhogpithznvphxwr/settings/api-keys), Abschnitt *Secret keys* |
   | `CRON_SECRET` | eine zufällige Zeichenfolge mit mindestens 32 Zeichen |

6. Gib in ARCA Hub unter Administration > Integrationen die E-Mail-Integration frei. Erst dann holt ARCA Hub Mails ab und versendet Antworten. Interne Notizen werden nie versendet.

## 6. Go-live

Sobald 1 bis 5 erledigt sind, schreibst du «Go». Dann mache ich Folgendes:

1. Ich entferne alle Demodaten: fiktive Kunden, Tickets und Konten `*@arca-hub.example`. Das ist nicht umkehrbar, deshalb nur auf dein ausdrückliches Go.
2. Ich stelle den Zugriffsschutz um: hub.arca-it.ch und portal.arca-it.ch sind dann öffentlich erreichbar (mit ARCA-Hub-Anmeldung), die Vercel-Testadressen bleiben geschützt.
3. Ich prüfe Anmeldung, Portal-Isolation und Finanzdaten-Schutz auf der echten Adresse.

## 7. Nach Go-live

1. Unter Administration > Mitarbeitende legst du die echten Konten an oder gibst die Microsoft-Anmeldungen frei. Neue Mitarbeitende haben keine Finanzrechte, bis du sie vergibst.
2. Jede Person richtet unter **Konto** die Zwei-Faktor-Anmeldung ein. Danach schaltest du unter Administration > Einstellungen > Allgemein **MFA verlangen** ein. Wer sich mit Microsoft anmeldet, ist über Microsoft bereits abgesichert.
3. Kunden kannst du anlegen oder mir eine Liste (CSV/Excel) geben. Inventar lässt sich per CSV importieren.
4. Setz auf www.arca-it.ch einen Link «Kundenportal» auf portal.arca-it.ch.
5. Das Konto support@arca-it.ch (IT-Mitarbeiter) bleibt bestehen.

## Datenschutz

Die Daten liegen in Zürich (Supabase, eu-central-2). Die Anwendung läuft in Frankfurt (Vercel, fra1). Für beide Anbieter gibt es Auftragsverarbeitungsverträge (DPA), die du im jeweiligen Konto abschliessen kannst.
