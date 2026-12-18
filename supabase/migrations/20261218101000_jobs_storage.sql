-- =====================================================================
-- Zeitgesteuerte Jobs (pg_cron) und privater Dateispeicher
-- =====================================================================
-- Die Jobs laufen in der Datenbank, unabhängig davon, ob jemand die
-- Anwendung geöffnet hat.

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    -- Wartungstickets: täglich 05:00 UTC (06:00/07:00 Zürich)
    perform cron.schedule('arca-maintenance', '0 5 * * *', 'select public.generate_maintenance_tickets(null)');
    -- Erinnerungen: täglich 05:15 UTC
    perform cron.schedule('arca-reminders', '15 5 * * *', 'select public.generate_reminders()');
  else
    raise notice 'pg_cron nicht verfügbar (lokale Testumgebung) – Jobs nicht eingeplant';
  end if;
end $$;

-- Privater Bucket; Zugriff ausschliesslich über den Server (signierte URLs nach Berechtigungsprüfung)
insert into storage.buckets (id, name, public, file_size_limit)
values ('arca-files', 'arca-files', false, 26214400)
on conflict (id) do update set public = false;
-- Bewusst keine Policies auf storage.objects für anon/authenticated: direkter Zugriff ist gesperrt.
