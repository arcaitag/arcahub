-- Änderungshistorie pro Kunde: audit_log erhält den Kundenbezug, Lesezugriff respektiert Kundeneinschränkungen.
alter table public.audit_log add column if not exists customer_id uuid;
create index if not exists audit_log_customer_idx on public.audit_log (customer_id, created_at desc) where customer_id is not null;

create or replace function public.audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  diff jsonb;
  rec_id text;
  cust uuid;
  j jsonb := to_jsonb(coalesce(new, old));
  fin boolean := coalesce(tg_argv[0], 'false')::boolean;
begin
  rec_id := coalesce(j ->> 'id', j ->> 'customer_id', j ->> 'time_entry_id');
  cust := case when tg_table_name = 'customers' then (j ->> 'id')::uuid
               when j ? 'customer_id' then nullif(j ->> 'customer_id', '')::uuid end;
  if tg_op = 'INSERT' then
    diff := to_jsonb(new);
  elsif tg_op = 'DELETE' then
    diff := to_jsonb(old);
  else
    select jsonb_object_agg(n.key, jsonb_build_object('alt', o.value, 'neu', n.value)) into diff
    from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o on o.key = n.key
    where n.value is distinct from o.value and n.key not in ('updated_at','search','content','content_text');
    if diff is null then return new; end if;
  end if;
  diff := diff - 'search' - 'content';
  insert into public.audit_log (table_name, record_id, action, actor_id, changed, is_financial, customer_id)
  values (tg_table_name, rec_id, lower(tg_op), auth.uid(), diff, fin, cust);
  return coalesce(new, old);
end $$;

-- Bestehende Einträge nachträglich zuordnen
update public.audit_log set customer_id = record_id::uuid
  where customer_id is null and table_name = 'customers' and record_id ~ '^[0-9a-f-]{36}$';
update public.audit_log set customer_id = (changed ->> 'customer_id')::uuid
  where customer_id is null and changed ? 'customer_id' and jsonb_typeof(changed -> 'customer_id') = 'string';
update public.audit_log a set customer_id = t.customer_id from public.tickets t
  where a.customer_id is null and a.table_name = 'tickets' and a.record_id = t.id::text;
update public.audit_log a set customer_id = t.customer_id from public.time_entries t
  where a.customer_id is null and a.table_name = 'time_entries' and a.record_id = t.id::text;

drop policy if exists audit_read on public.audit_log;
create policy audit_read on public.audit_log for select to authenticated
  using (public.has_perm('audit.view') and ((not is_financial) or public.has_perm('finance.revenue.view'))
         and (customer_id is null or public.can_access_customer(customer_id)));
