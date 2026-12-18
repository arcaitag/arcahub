-- Automatische Vertragsverlängerung: abgelaufene Verträge mit auto_renew werden um renewal_months verlängert,
-- Verträge ohne Verlängerung werden nach Ablauf auf «abgelaufen» gesetzt.
create or replace function public.roll_contracts() returns int
language plpgsql security definer set search_path = public as $$
declare cnt int := 0; n int; today date := public.ch_today();
begin
  loop
    update public.contracts
       set end_date = (end_date + make_interval(months => coalesce(renewal_months, 12)))::date
     where status = 'aktiv' and auto_renew and end_date is not null and end_date < today;
    get diagnostics n = row_count;
    cnt := cnt + n;
    exit when n = 0;
  end loop;
  update public.contracts set status = 'abgelaufen'
   where status in ('aktiv','gekuendigt') and not auto_renew and end_date is not null and end_date < today;
  get diagnostics n = row_count;
  return cnt + n;
end $$;
revoke execute on function public.roll_contracts() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('arca-contracts', '30 4 * * *', 'select public.roll_contracts()');
  end if;
end $$;
