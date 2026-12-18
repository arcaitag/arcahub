# Architektur

## Grundsätze

1. **Der Kunde ist die zentrale Einheit.** Tickets, Dokumentation, Inventar, Verträge, Lizenzen, Projekte, Wartungen,
   Zeiten und Dateien hängen an einem Kunden. Arca-IT selbst ist ein Kunde mit `is_internal = true` («Arca-IT intern»).
2. **Berechtigungen werden in der Datenbank durchgesetzt.** Jede Tabelle hat Row Level Security. Die Oberfläche blendet
   zusätzlich aus, was nicht erlaubt ist, verlässt sich aber nicht darauf.
3. **Finanzdaten sind physisch getrennt.** Beträge liegen in eigenen Tabellen (`time_entry_amounts`, `contract_financials`,
   `license_financials`, `project_financials`, `invoices*`, `service_rates`, `customer_rates`, `customer_billing`, `billing_settings`)
   und werden nur mit dem jeweiligen Finanzrecht gelesen. Datenlader holen sie nur mit `withFinance`.
4. **Kein Browserzugriff auf die Datenbank.** Server Components und Server Actions verwenden die Sitzung der Person.
   Der Service-Schlüssel wird ausschliesslich im E-Mail-Cron verwendet.

## Aufbau

```
src/app/(app)/…        interne Oberfläche (requireStaff mit Berechtigung pro Seite)
src/app/portal/…       Kundenportal (requireCustomer, Daten nur über portal_* Funktionen)
src/app/api/…          Exporte (CSV, Excel, PDF), Dateien, Cron
src/lib/data/…         serverseitige Datenlader
src/lib/actions/…      Server Actions mit zod-Validierung, jede prüft das Recht (assertStaff)
src/lib/server/…       nur serverseitig: Dateien, CSV, PDF, Microsoft Graph
supabase/migrations/   Schema, RLS, Funktionen, Jobs (fortlaufend nummeriert)
tests/                 Vitest: Datenbank- und Sicherheitstests
```

## Rollen und Rechte

Rechte (`permissions`) sind Rollen zugeordnet (`role_permissions`) und können pro Person erlaubt oder verweigert werden
(`user_permission_overrides`). Mitarbeitende lassen sich auf einzelne Kunden einschränken (`restrict_customers` und
`user_customer_access`). `has_perm()` und `can_access_customer()` sind die Bausteine aller Policies.

Systemrollen: Superadministrator, Geschäftsleitung, Teamleiter, IT-Mitarbeiter, Buchhaltung, Lernender, Externer Mitarbeiter,
Kunde, Kundenadministrator. Weitere Rollen lassen sich in der Administration anlegen.

## Zeiterfassung und Verrechnung

- Ansätze gelten ab einem Datum (`service_rates`, kundenspezifisch `customer_rates`). Beim Erfassen wird der Betrag berechnet
  und in `time_entry_amounts` festgeschrieben, spätere Ansatzänderungen verändern bestehende Einträge nicht.
- Rapporte (`billing_create_draft`) übernehmen alle offenen, verrechenbaren Leistungen eines Zeitraums, runden gemäss
  Kunden- bzw. Standardeinstellung, ziehen Kontingente ab und ergänzen Pauschalen, Spesen, Reise und MWST.
- Status: Entwurf → Freigegeben → Verrechnet, Storno gibt Zeiten wieder frei. Korrekturen werden mit Begründung protokolliert.
- Exporte: PDF im Arca-Layout (mit oder ohne Beträge), Excel, Buchhaltungs-CSV (Schnittstelle vorbereitet).

## Automatisierung (pg_cron, UTC)

| Job | Zeit | Funktion |
| --- | --- | --- |
| arca-contracts | 04:30 | `roll_contracts()` verlängert Verträge mit automatischer Erneuerung |
| arca-maintenance | 05:00 | `generate_maintenance_tickets()` erstellt Wartungstickets |
| arca-reminders | 05:15 | `generate_reminders()` Kündigungsfristen, Lizenzen, Garantien, Dokumentprüfungen |

## E-Mail (vorbereitet, inaktiv)

Eingehende E-Mails werden über `ingest_inbound_email()` zugeordnet (Message-ID, Ticketnummer im Betreff, Absender und
Domäne). Antworten an Kunden landen als `email_messages` im Ausgang und werden von `/api/cron/mail` über Microsoft Graph
versendet. Interne Notizen liegen in `ticket_notes` und können technisch nicht in diesen Ausgang gelangen.
