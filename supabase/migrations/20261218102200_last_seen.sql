-- Zuletzt aktiv: gedrosselt nachführen, ohne das Audit-Log zu füllen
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
    where n.value is distinct from o.value and n.key not in ('updated_at','last_seen_at','search','content','content_text');
    if diff is null then return new; end if;
  end if;
  diff := diff - 'search' - 'content';
  insert into public.audit_log (table_name, record_id, action, actor_id, changed, is_financial, customer_id)
  values (tg_table_name, rec_id, lower(tg_op), auth.uid(), diff, fin, cust);
  return coalesce(new, old);
end $$;

create or replace function public.touch_last_seen() returns void
language sql security definer set search_path = public as $$
  update public.profiles set last_seen_at = now()
  where id = auth.uid() and (last_seen_at is null or last_seen_at < now() - interval '5 minutes')
$$;
revoke execute on function public.touch_last_seen() from public, anon;
grant execute on function public.touch_last_seen() to authenticated;
