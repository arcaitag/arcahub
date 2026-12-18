#!/usr/bin/env bash
# Setzt die lokale Test-Datenbank (ohne Docker) neu auf.
set -euo pipefail
cd "$(dirname "$0")/.."
export PGPASSWORD=${PGPASSWORD:-postgres}
H=${PGHOST:-localhost}
psql -h $H -U postgres -q -c "drop database if exists arca" -c "create database arca"
psql -h $H -U postgres -d arca -q -v ON_ERROR_STOP=1 -f scripts/local-auth-shim.sql
for f in supabase/migrations/*.sql; do
  psql -h $H -U postgres -d arca -q -v ON_ERROR_STOP=1 -f "$f" > /dev/null 2> >(grep -v NOTICE >&2) || { echo "FEHLER in $f"; exit 1; }
done
if [ "${1:-}" = "--seed" ]; then
  # Passwort der Demokonten: aus ARCA_SEED_PASSWORD oder zufällig (lokale Tests melden sich nicht mit Passwort an)
  SEED_PW=${ARCA_SEED_PASSWORD:-$(head -c 24 /dev/urandom | base64 | tr -d '/+=')}
  PGOPTIONS="-c arca.seed_password=$SEED_PW" psql -h $H -U postgres -d arca -q -v ON_ERROR_STOP=1 -f supabase/seed.sql > /dev/null
fi
echo "Lokale Datenbank bereit."
