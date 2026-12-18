-- =====================================================================
-- Härtung gemäss Supabase Security Advisor
-- =====================================================================

-- 1. Fester search_path für alle Hilfsfunktionen
alter function public.touch_updated_at() set search_path = public;
alter function public.ch_today() set search_path = public;
alter function public.tags_text(text[]) set search_path = public;
alter function public.ticket_ref(int) set search_path = public;
alter function public.ticket_checklist_touch() set search_path = public;
alter function public.time_entries_delete_guard() set search_path = public;
alter function public.round_minutes(int, int, text, int) set search_path = public;
alter function public.documents_secret_guard() set search_path = public;
alter function public.project_tasks_touch() set search_path = public;
alter function public.next_interval_date(date, text, int) set search_path = public;

-- 2. Ausführungsrechte: PUBLIC entziehen, nur authenticated/service_role
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
alter default privileges in schema public revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon;

-- 3. Triggerfunktionen und interne Funktionen sind nicht per API aufrufbar
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (
      p.prorettype = 'trigger'::regtype
      or p.proname in ('generate_maintenance_tickets','generate_reminders','billing_recalc','_create_folder_tree','_remind_once','notify',
        'resolve_rate','resolve_rate_value','ingest_inbound_email','_create_ticket_from_email')
    )
  loop
    execute format('revoke execute on function %s from authenticated', f.sig);
  end loop;
end $$;

-- 4. reminder_log ist rein intern (nur Systemfunktionen schreiben)
create policy reminder_log_none on public.reminder_log for select to authenticated using (false);
