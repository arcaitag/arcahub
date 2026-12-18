-- Wartung: Generierung pro Plan (für «Jetzt ausführen» eines einzelnen Plans)
create or replace function public._maintenance_generate(p_id uuid, p_horizon date) returns int
language plpgsql security definer set search_path = public as $$
declare
  p public.maintenance_plans;
  due date; cnt int := 0; run_id uuid; tid uuid; item jsonb; i int; a uuid;
begin
  select * into p from public.maintenance_plans where id = p_id and is_active for update skip locked;
  if not found then return 0; end if;
  due := p.next_due;
  while due <= p_horizon loop
    run_id := null;
    insert into public.maintenance_runs (plan_id, due_date) values (p.id, due)
    on conflict (plan_id, due_date) do nothing returning id into run_id;
    if run_id is not null then
      insert into public.tickets (subject, description, customer_id, assignee_id, category_id, priority, status, source, due_at, scheduled_at, maintenance_run_id)
      values (p.title || ' – ' || to_char(due, 'DD.MM.YYYY'), p.description, p.customer_id, p.assignee_id, p.category_id, p.priority,
        case when p.assignee_id is null then 'neu'::public.ticket_status else 'geplant'::public.ticket_status end, 'wartung',
        (due::timestamp + time '17:00') at time zone 'Europe/Zurich', (due::timestamp + time '08:00') at time zone 'Europe/Zurich', run_id)
      returning id into tid;
      update public.maintenance_runs set ticket_id = tid where id = run_id;
      i := 0;
      for item in select * from jsonb_array_elements(p.checklist) loop
        i := i + 1;
        insert into public.ticket_checklist_items (ticket_id, label, sort) values (tid, coalesce(item ->> 'label', item #>> '{}'), i);
      end loop;
      foreach a in array p.asset_ids loop
        insert into public.ticket_assets (ticket_id, asset_id) select tid, a where exists (select 1 from public.assets where id = a and customer_id = p.customer_id) on conflict do nothing;
      end loop;
      if p.document_id is not null then
        insert into public.document_links (document_id, target_type, target_id)
        select p.document_id, 'ticket', tid where not exists (select 1 from public.document_links where document_id = p.document_id and target_type = 'ticket' and target_id = tid);
      end if;
      cnt := cnt + 1;
    end if;
    due := public.next_interval_date(due, p.interval_unit, p.interval_count);
    if p.skip_weekends and p.interval_unit = 'taeglich' then
      while extract(isodow from due) in (6, 7) loop due := due + 1; end loop;
    end if;
  end loop;
  update public.maintenance_plans set next_due = due, last_generated_at = case when cnt > 0 then now() else last_generated_at end where id = p.id;
  return cnt;
end $$;
revoke execute on function public._maintenance_generate(uuid, date) from public, anon, authenticated;

create or replace function public.generate_maintenance_tickets(p_until date default null) returns int
language plpgsql security definer set search_path = public as $$
declare r record; cnt int := 0;
begin
  for r in select id, lead_days from public.maintenance_plans where is_active loop
    cnt := cnt + public._maintenance_generate(r.id, coalesce(p_until, public.ch_today()) + r.lead_days);
  end loop;
  return cnt;
end $$;
revoke execute on function public.generate_maintenance_tickets(date) from public, anon, authenticated;

-- Nächste Fälligkeit eines Plans sofort als Ticket erzeugen
create or replace function public.run_maintenance_plan(p_plan uuid) returns int
language plpgsql security definer set search_path = public as $$
declare p public.maintenance_plans; n int;
begin
  select * into p from public.maintenance_plans where id = p_plan;
  if not found or not (public.has_perm('maintenance.manage') and public.can_access_customer(p.customer_id)) then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  if not p.is_active then raise exception 'Der Wartungsplan ist pausiert'; end if;
  perform public._maintenance_generate(p.id, p.next_due);
  select t.number into n from public.maintenance_runs r join public.tickets t on t.id = r.ticket_id
   where r.plan_id = p.id and r.due_date = p.next_due;
  return n;
end $$;
revoke execute on function public.run_maintenance_plan(uuid) from public, anon;
grant execute on function public.run_maintenance_plan(uuid) to authenticated;
