-- Exporte (CSV, PDF, Etiketten) werden im Audit-Log protokolliert.
create or replace function public.log_export(p_kind text, p_count int, p_filter jsonb default '{}'::jsonb, p_financial boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'Keine Berechtigung'; end if;
  if p_kind !~ '^[a-z_]{2,40}$' then raise exception 'Ungültiger Export'; end if;
  insert into public.audit_log (table_name, record_id, action, actor_id, changed, is_financial)
  values ('export', p_kind, 'export', auth.uid(), jsonb_build_object('anzahl', p_count, 'filter', coalesce(p_filter, '{}'::jsonb)), p_financial);
end $$;
revoke execute on function public.log_export(text, int, jsonb, boolean) from public, anon;
grant execute on function public.log_export(text, int, jsonb, boolean) to authenticated;
