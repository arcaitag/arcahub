-- Auswertungen: Aggregationen laufen als SECURITY INVOKER, d.h. RLS des Aufrufers gilt.
-- Beträge kommen ausschliesslich aus report_revenue, das zusätzlich finance.reports verlangt.

create or replace function public.report_time(p_from date, p_to date, p_customer uuid default null) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare r jsonb;
begin
  if not (public.is_staff() and (public.has_perm('reports.view') or public.has_perm('finance.reports'))) then
    raise exception 'Keine Berechtigung';
  end if;
  with te as (
    select t.* from public.time_entries t
    where t.entry_date between p_from and p_to and (p_customer is null or t.customer_id = p_customer)
  ), staff as (select * from public.staff_directory())
  select jsonb_build_object(
    'total_minutes', (select coalesce(sum(duration_minutes), 0) from te),
    'billable_minutes', (select coalesce(sum(duration_minutes) filter (where billable), 0) from te),
    'travel_minutes', (select coalesce(sum(travel_minutes), 0) from te),
    'entries', (select count(*) from te),
    'by_month', coalesce((select jsonb_agg(x order by x->>'month') from (
        select jsonb_build_object('month', to_char(entry_date, 'YYYY-MM'), 'billable', sum(duration_minutes) filter (where billable), 'internal', sum(duration_minutes) filter (where not billable)) x
        from te group by to_char(entry_date, 'YYYY-MM')) m), '[]'),
    'by_customer', coalesce((select jsonb_agg(x order by (x->>'minutes')::int desc) from (
        select jsonb_build_object('id', c.id, 'name', c.name, 'minutes', sum(te.duration_minutes), 'billable', coalesce(sum(te.duration_minutes) filter (where te.billable), 0), 'open', coalesce(sum(te.duration_minutes) filter (where te.billable and te.billing_status = 'offen'), 0)) x
        from te join public.customers c on c.id = te.customer_id group by c.id, c.name) m), '[]'),
    'by_user', coalesce((select jsonb_agg(x order by (x->>'minutes')::int desc) from (
        select jsonb_build_object('id', te.user_id, 'name', coalesce(s.full_name, 'Unbekannt'), 'minutes', sum(te.duration_minutes), 'billable', coalesce(sum(te.duration_minutes) filter (where te.billable), 0)) x
        from te left join staff s on s.id = te.user_id group by te.user_id, s.full_name) m), '[]'),
    'by_category', coalesce((select jsonb_agg(x order by (x->>'minutes')::int desc) from (
        select jsonb_build_object('name', coalesce(sc.name, 'Ohne Kategorie'), 'minutes', sum(te.duration_minutes)) x
        from te left join public.service_categories sc on sc.id = te.service_category_id group by sc.name) m), '[]')
  ) into r;
  return r;
end $$;

create or replace function public.report_tickets(p_from date, p_to date, p_customer uuid default null) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare r jsonb; t_from timestamptz := (p_from::timestamp at time zone 'Europe/Zurich'); t_to timestamptz := ((p_to + 1)::timestamp at time zone 'Europe/Zurich');
begin
  if not (public.is_staff() and (public.has_perm('reports.view') or public.has_perm('finance.reports'))) then
    raise exception 'Keine Berechtigung';
  end if;
  with tk as (select * from public.tickets where (p_customer is null or customer_id = p_customer))
  select jsonb_build_object(
    'created', (select count(*) from tk where created_at >= t_from and created_at < t_to),
    'resolved', (select count(*) from tk where resolved_at >= t_from and resolved_at < t_to),
    'open_now', (select count(*) from tk where status::text in ('neu','zugewiesen','in_bearbeitung','warten_kunde','warten_drittanbieter','geplant')),
    'avg_resolution_hours', (select round(avg(extract(epoch from resolved_at - created_at) / 3600)::numeric, 1) from tk where resolved_at >= t_from and resolved_at < t_to),
    'sla_response_ok', (select count(*) from tk where created_at >= t_from and created_at < t_to and response_due_at is not null and first_response_at is not null and first_response_at <= response_due_at),
    'sla_response_total', (select count(*) from tk where created_at >= t_from and created_at < t_to and response_due_at is not null and (first_response_at is not null or response_due_at < now())),
    'sla_resolution_ok', (select count(*) from tk where resolved_at >= t_from and resolved_at < t_to and due_at is not null and resolved_at <= due_at),
    'sla_resolution_total', (select count(*) from tk where resolved_at >= t_from and resolved_at < t_to and due_at is not null),
    'by_priority', coalesce((select jsonb_object_agg(priority, n) from (select priority::text, count(*) n from tk where created_at >= t_from and created_at < t_to group by priority) p), '{}'),
    'by_category', coalesce((select jsonb_agg(x order by (x->>'n')::int desc) from (
        select jsonb_build_object('name', coalesce(c.name, 'Ohne Kategorie'), 'n', count(*)) x
        from tk left join public.ticket_categories c on c.id = tk.category_id where tk.created_at >= t_from and tk.created_at < t_to group by c.name) m), '[]')
  ) into r;
  return r;
end $$;

create or replace function public.report_revenue(p_from date, p_to date, p_customer uuid default null) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare r jsonb;
begin
  if not (public.is_staff() and public.has_perm('finance.reports') and public.has_perm('finance.revenue.view')) then
    raise exception 'Keine Berechtigung';
  end if;
  with te as (
    select t.id, t.customer_id, t.entry_date, t.billing_status, t.expenses_chf, a.amount_chf + a.travel_amount_chf as amount
    from public.time_entries t join public.time_entry_amounts a on a.time_entry_id = t.id
    where t.billable and t.entry_date between p_from and p_to and (p_customer is null or t.customer_id = p_customer)
  )
  select jsonb_build_object(
    'total', (select coalesce(sum(amount + expenses_chf), 0) from te),
    'open', (select coalesce(sum(amount + expenses_chf) filter (where billing_status = 'offen'), 0) from te),
    'invoiced', (select coalesce(sum(subtotal_chf + flat_fee_chf + expenses_chf + travel_chf), 0) from public.invoices
                  where status in ('freigegeben','verrechnet') and period_end between p_from and p_to and (p_customer is null or customer_id = p_customer)),
    'by_month', coalesce((select jsonb_agg(x order by x->>'month') from (
        select jsonb_build_object('month', to_char(entry_date, 'YYYY-MM'), 'amount', round(sum(amount + expenses_chf), 2)) x from te group by to_char(entry_date, 'YYYY-MM')) m), '[]'),
    'by_customer', coalesce((select jsonb_object_agg(customer_id, a) from (select customer_id, round(sum(amount + expenses_chf), 2) a from te group by customer_id) m), '{}')
  ) into r;
  return r;
end $$;

revoke execute on function public.report_time(date, date, uuid) from public, anon;
revoke execute on function public.report_tickets(date, date, uuid) from public, anon;
revoke execute on function public.report_revenue(date, date, uuid) from public, anon;
grant execute on function public.report_time(date, date, uuid) to authenticated;
grant execute on function public.report_tickets(date, date, uuid) to authenticated;
grant execute on function public.report_revenue(date, date, uuid) to authenticated;
