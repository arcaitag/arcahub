# ARCA Hub

Interne ITSM-Plattform der Arca-IT AG, Bern: Tickets, Kunden, IT-Dokumentation, Inventar, Zeiterfassung,
Verrechnung, Wissensdatenbank, Projekte, Wartungen, Verträge und Lizenzen, Kalender, Kundenportal und Administration.
Oberfläche vollständig in Deutsch (Schweiz), Beträge in CHF, Datumsformat TT.MM.JJJJ, Zeitzone Europe/Zurich.

## Technik

- Next.js 16 (App Router, Server Components, Server Actions), React 19, TypeScript, Tailwind CSS 4
- Supabase in der Region Zürich (eu-central-2): Postgres mit Row Level Security, Auth mit TOTP-MFA, privater Speicher, pg_cron
- Der Browser spricht nie direkt mit der Datenbank. Alle Zugriffe laufen serverseitig mit der Sitzung der angemeldeten Person (httpOnly-Cookies).

Details: [ARCHITECTURE.md](ARCHITECTURE.md), [SECURITY.md](SECURITY.md), Stand und offene Punkte: [PROJECT_STATUS.md](PROJECT_STATUS.md).

## Lokal starten

```bash
pnpm install
cp .env.example .env.local     # Supabase-URL und Publishable Key eintragen
pnpm dev
```

Datenbankschema: `supabase/migrations/` (in Reihenfolge anwenden, z. B. `supabase db push`).
Demodaten (nur fiktive Daten, Domäne `arca-hub.example`): `supabase/seed.sql`, benötigt `arca.seed_password`.

## Tests

```bash
pnpm db:reset-local   # lokale Postgres-Instanz: alle Migrationen plus Demodaten
pnpm test             # Berechtigungs-, Finanzdaten-, Isolations- und Sicherheitstests
pnpm typecheck
# Gegen einen laufenden Server: keine Beträge für Personen ohne Finanzrecht
ARCA_SEED_PASSWORD=... BASE_URL=http://localhost:3000 node scripts/leakcheck.mjs
```

Die GitHub-Action `.github/workflows/ci.yml` führt Typprüfung und alle Tests bei jedem Push aus.

## Umgebungen

| Variable | Zweck |
| --- | --- |
| `ARCA_ENV` | `development`, `staging` oder `production`. Der Rollenwechsel zum Testen existiert nur bei `development` im Entwicklungsserver. |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Öffentlicher Zugang, durch RLS geschützt |
| `SUPABASE_SECRET_KEY`, `CRON_SECRET`, `GRAPH_*` | Nur für den E-Mail-Abruf. Erst nach Freigabe setzen, ausschliesslich in der Secret-Verwaltung von Vercel. |
