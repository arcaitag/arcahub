# Projektstand ARCA Hub

Stand: 18.12.2026

## Umgebung

| Was | Wo |
| --- | --- |
| Testauftritt (nur für angemeldete Mitglieder des Vercel-Teams arcaitag) | https://arca-hub-arcaitag.vercel.app |
| Datenbank, Auth, Dateien | Supabase-Projekt `arca-hub` (eu-central-2, Zürich), kostenloser Plan |
| Quellcode | https://github.com/arcaitag/arcahub |
| Demodaten | ausschliesslich fiktiv, Konten `*@arca-hub.example` |

Anleitung für den Produktivbetrieb: [docs/PRODUKTION.md](docs/PRODUKTION.md)

## Fertig

| Bereich | Inhalt |
| --- | --- |
| Anmeldung | E-Mail und Passwort, TOTP-MFA (vorbereitet, über Einstellungen einschaltbar), Passwortwechsel beim ersten Login, Microsoft-SSO-Domänen mit Freigabe |
| Rollen und Rechte | Rollenmatrix für Mitarbeitende und Portal, individuelle Ausnahmen, Kundenbeschränkung für Externe; alles serverseitig per RLS durchgesetzt; Schutz gegen Rechteausweitung |
| Dashboard | Kennzahlen je nach Berechtigung, eigene Tickets, Fristen |
| Tickets | Liste, Kanban, Detail mit Verlauf, interne Notizen (nie im Portal, nie per Mail), SLA, Zuordnung von E-Mails |
| Kunden | Zentrale Kundenseite mit Kontakten, Standorten, Tickets, Dokumentation, Inventar, Verträgen, Zeiten, Dateien, Änderungshistorie; Bereich «Arca-IT intern» |
| IT-Dokumentation | Explorer, Editor, Versionen, Vollständigkeit, Prüffristen, Druckansicht; Passwörter werden beim Speichern abgelehnt (nur Verweise auf den Passwortmanager) |
| Inventar | Geräte, Netzwerk, CSV-Import und -Export, QR-Etiketten |
| Zeiterfassung | Wochenansicht, Erfassen aus Ticket und Projekt, Ansätze werden beim Erfassen fixiert |
| Verrechnung | Entwürfe, Freigabe, Verbuchen, Storno, Korrekturen, Kontingente, Pauschalen, Spesen und Reisekosten, Rundung, MWST, PDF im Arca-CI, Excel, Buchhaltungsexport (CSV); Rapporte mit oder ohne Beträge |
| Auswertungen | Zeit, Tickets, SLA; Leistungswert nur mit Finanzrecht; CSV-Export |
| Wissensdatenbank | Artikel, Kategorien, Suche |
| Projekte | Übersicht, Kanban, Meilensteine, Aufwand und Budget (Budget nur mit Finanzrecht) |
| Wartungen | Pläne, automatische Ticketerzeugung (pg_cron), manuelles Auslösen |
| Verträge und Lizenzen | Laufzeiten, Kündigungsfristen, Erinnerungen, automatische Verlängerung; Konditionen nur mit Finanzrecht |
| Kalender | Termine, geplante Tickets, Wartungen, Meilensteine, Fristen |
| Kundenportal | Tickets mit Anhängen, Antworten, Wiedereröffnen, Bewertung, freigegebene Dokumente, Leistungsrapporte, Konto; strikt auf den eigenen Kunden beschränkt |
| Administration | Mitarbeitende, Portalbenutzer, Rollen, Einstellungen, Ansätze, Kundenkonditionen, SLA, Kategorien, Audit-Log, Integrationen, Antwortvorlagen, Automatisierungen |
| Tests | 38 Datenbank- und Unit-Tests (Finanzdaten, Rechteausweitung, Portal-Isolation, Dokumentationsschutz), Leckprüfung gegen den laufenden Server, CI-Workflow |

## Bewusst blockiert (wartet auf Freigabe)

Diese Funktionen sind gebaut, aber deaktiviert und in der Oberfläche als «nicht aktiv» markiert.

| Funktion | Was fehlt |
| --- | --- |
| E-Mail-Eingang und -Versand über support@arca-it.ch | Ihre Freigabe; App-Registrierung in Entra ID (Mail.ReadWrite, Mail.Send für das Postfach); danach in Vercel als Secrets: `GRAPH_TENANT_ID`, `GRAPH_CLIENT_ID`, `GRAPH_CLIENT_SECRET`, `SUPABASE_SECRET_KEY`, `CRON_SECRET`; anschliessend Freigabe unter Administration > Integrationen |
| Microsoft 365 je Kunde | Ihre Freigabe und eine separate Graph-Anbindung pro Kunde |
| Microsoft-SSO | Azure-Provider in Supabase Auth konfigurieren |
| Buchhaltungsschnittstelle | Zielsystem festlegen; vorbereitet ist ein CSV-Export |

## Offen vor dem Produktivbetrieb

1. **MFA einschalten.** Unter Administration > Einstellungen > Allgemein. Vorher richtet jede Person unter «Konto» ihren zweiten Faktor ein.
2. **Supabase Pro.** Der kostenlose Plan hat keine automatischen Backups und pausiert nach 7 Tagen ohne Aktivität.
3. **Vercel Pro.** Mit Hobby läuft der E-Mail-Abruf nur einmal täglich (statt alle paar Minuten).
4. **Eigene Domain** (z. B. hub.arca-it.ch) und die passende Redirect-URL in Supabase Auth.
5. **Echte Daten.** Demodaten mit `scripts/reset-demo.sql` entfernen, dann Mitarbeitende und Kunden anlegen.
6. **Testspuren in den Demodaten.** Ticket ARCA-1043 (Portal-Test mit Anhang) und der ohne Beträge freigegebene Rapport LR-2026019 stammen aus den End-to-End-Tests.
7. **Temporäre Ladefunktion.** Die Supabase-Edge-Function `db-loader` diente nur zum Einspielen des Schemas und ist abgeschaltet.

## Demo-Konten

Alle Konten haben dasselbe Passwort, das nicht im Repository liegt (`ARCA_SEED_PASSWORD`).

| Konto | Rolle |
| --- | --- |
| daniel.wyss@arca-hub.example | Geschäftsleitung (alle Finanzrechte) |
| laura.meier@arca-hub.example | Teamleitung (keine Finanzdaten) |
| sam.keller@arca-hub.example | IT-Mitarbeiter |
| nadia.rossi@arca-hub.example | Buchhaltung |
| tim.zuercher@arca-hub.example | Lernender |
| marco.bianchi@arca-hub.example | Externer, nur zwei Kunden |
| admin@arca-hub.example | Superadmin |
| portal.sonnental@arca-hub.example, portal.nova@arca-hub.example | Kundenportal |
| portal.alpenblick@arca-hub.example | Kundenportal, Kundenadmin |
