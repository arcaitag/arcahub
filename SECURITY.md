# Sicherheit

## Zugriff

- Anmeldung über Supabase Auth, Sitzung in httpOnly-, secure- und SameSite-Cookies. Neue Konten müssen das Initialpasswort ändern.
- Zwei-Faktor-Anmeldung (TOTP) kann zentral erzwungen werden (`app_settings.mfa_required`). Ist sie aktiv, gelten Sitzungen
  ohne zweiten Faktor in allen Policies als nicht angemeldet. **Für den Produktivbetrieb einschalten.**
- Content-Security-Policy mit Nonce, `frame-ancestors 'none'`, keine Inline-Skripte, `no-store` für Seiten mit Daten.

## Rechte

- Row Level Security auf allen Tabellen. Policies prüfen Rechte (`has_perm`) und Kundenzugriff (`can_access_customer`).
- Schutz gegen Rechteausweitung (Trigger): niemand ändert die eigene Rolle, den eigenen Status oder eigene Ausnahmen;
  Rollen mit Finanz- oder Verwaltungsrechten vergibt nur, wer Rechte verwalten darf; die Rechte des Superadministrators
  sind fest; der letzte aktive Superadministrator bleibt bestehen; Ausnahmen gelten nur für aktive Konten.
- Neue Mitarbeitende erhalten standardmässig die Rolle IT-Mitarbeiter ohne Finanzrechte.

## Finanzdaten

Ohne Finanzrecht werden Beträge gar nicht erst ausgeliefert: nicht im HTML, nicht in RSC-Daten, nicht in Exporten,
Suchresultaten, Dashboards oder Dateien. Geprüft durch `tests/db/finance.test.ts` und `scripts/leakcheck.mjs`.

## Kundenportal

Portalbenutzer haben keine Leserechte auf Tabellen. Alle Daten kommen aus `portal_*`-Funktionen, die den Kunden aus der
Sitzung ableiten. Interne Notizen, interne Nachrichten, interne Dateien und Mitarbeiterdaten werden nie ausgeliefert.
Rapporte erscheinen nur nach Freigabe, Beträge nur bei Freigabe mit Beträgen. Geprüft durch `tests/db/portal.test.ts`.

## Keine Zugangsdaten in der Anwendung

Dokumentation, Inventar-, Vertrags- und Lizenznotizen lehnen Texte ab, die wie Passwörter, API-Schlüssel oder private
Schlüssel aussehen (Anwendung und Datenbank-Trigger). Vorgesehen sind nur Verweise auf den Passwortmanager.
API-Schlüssel der Integrationen liegen ausschliesslich in der Secret-Verwaltung von Vercel.

## Protokoll

Änderungen an allen fachlichen Tabellen, Passwort-Resets und jeder Export werden in `audit_log` festgehalten.
Finanzbezogene Einträge sehen nur Personen mit Finanzrecht, Kundeneinschränkungen gelten auch hier.

## Testbetrieb

Der freie Rollenwechsel (`/dev/rollen`) existiert nur mit `ARCA_ENV=development` im Entwicklungsserver.
Alle Demodaten sind fiktiv (Domäne `arca-hub.example`).

## Meldung von Schwachstellen

Bitte direkt an die Geschäftsleitung der Arca-IT AG.
