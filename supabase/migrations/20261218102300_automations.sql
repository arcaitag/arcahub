-- Automatisierungen: Status der geplanten Jobs und manuelles Auslösen (nur mit admin.automations)
create or replace function public.automation_status() returns table (job text, schedule text, active boolean, last_run timestamptz, last_status text, last_message text)
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_staff() and public.has_perm('admin.automations')) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if to_regclass('cron.job') is null then return; end if;
  return query execute $q$
    select j.jobname::text, j.schedule::text, j.active, d.start_time, d.status::text, left(d.return_message, 200)::text
    from cron.job j
    left join lateral (select start_time, status, return_message from cron.job_run_details r where r.jobid = j.jobid order by start_time desc limit 1) d on true
    where j.jobname like 'arca-%' order by j.jobname
  $q$;
end $$;

create or replace function public.automation_run(p_job text) returns text
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not (public.is_staff() and public.has_perm('admin.automations')) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if p_job = 'arca-maintenance' then n := public.generate_maintenance_tickets(null); return format('%s Wartungstickets erstellt', coalesce(n, 0));
  elsif p_job = 'arca-reminders' then n := public.generate_reminders(); return format('%s Erinnerungen erzeugt', coalesce(n, 0));
  elsif p_job = 'arca-contracts' then n := public.roll_contracts(); return format('%s Verträge verlängert', coalesce(n, 0));
  else raise exception 'Unbekannter Job'; end if;
end $$;
revoke execute on function public.automation_status() from public, anon;
revoke execute on function public.automation_run(text) from public, anon;
grant execute on function public.automation_status() to authenticated;
grant execute on function public.automation_run(text) to authenticated;
