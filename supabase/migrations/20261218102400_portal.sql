-- Kundenportal: zusätzliche Absicherung und Rapportansicht
-- Nachrichten mit Kanal 'intern' werden im Portal nie ausgeliefert (interne Notizen liegen ohnehin in ticket_notes).
create or replace function public.portal_ticket(p_number int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  t public.tickets; res jsonb;
begin
  perform public.portal_assert();
  select * into t from public.tickets where number = p_number;
  if not found or not public.portal_visible_ticket(t) then return null; end if;
  select jsonb_build_object(
    'id', t.id, 'number', t.number, 'subject', t.subject, 'description', t.description,
    'status', t.status, 'priority', t.priority, 'created_at', t.created_at, 'updated_at', t.updated_at,
    'resolved_at', t.resolved_at, 'rating', t.rating, 'rating_comment', t.rating_comment,
    'contact_name', (select full_name from public.contacts where id = t.contact_id),
    'assignee_name', (select full_name from public.profiles where id = t.assignee_id),
    'category', (select name from public.ticket_categories where id = t.category_id),
    'messages', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'direction', m.direction, 'body', m.body, 'created_at', m.created_at,
        'author_name', coalesce(m.author_name, (select full_name from public.profiles where id = m.author_id)))
        order by m.created_at) from public.ticket_messages m where m.ticket_id = t.id and m.channel <> 'intern'), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('event', e.event, 'field', e.field, 'new_value', e.new_value, 'created_at', e.created_at) order by e.created_at)
        from public.ticket_events e where e.ticket_id = t.id and e.is_public), '[]'),
    'files', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'file_name', f.file_name, 'size_bytes', f.size_bytes, 'created_at', f.created_at) order by f.created_at)
        from public.files f where f.ticket_id = t.id and not f.is_internal), '[]')
  ) into res;
  return res;
end $$;

-- Freigegebener Leistungsrapport mit Positionen. Beträge nur, wenn mit Beträgen freigegeben.
create or replace function public.portal_report(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare i public.invoices; amounts boolean; res jsonb;
begin
  perform public.portal_assert();
  if not public.has_perm('portal.reports') then return null; end if;
  select * into i from public.invoices where id = p_id and customer_id = public.my_customer_id() and released_to_customer and status in ('freigegeben','verrechnet');
  if not found then return null; end if;
  amounts := i.released_with_amounts;
  select jsonb_build_object(
    'id', i.id, 'number', i.number, 'period_start', i.period_start, 'period_end', i.period_end, 'status', i.status, 'group_by', i.group_by,
    'rounding_minutes', i.rounding_minutes, 'total_minutes', i.total_minutes, 'notes', i.notes, 'with_amounts', amounts,
    'created_at', i.created_at, 'approved_at', i.approved_at, 'vat_rate', case when amounts then i.vat_rate end,
    'subtotal_chf', case when amounts then i.subtotal_chf end, 'flat_fee_chf', case when amounts then i.flat_fee_chf end,
    'expenses_chf', case when amounts then i.expenses_chf end, 'travel_chf', case when amounts then i.travel_chf end,
    'vat_chf', case when amounts then i.vat_chf end, 'total_chf', case when amounts then i.total_chf end,
    'customer', (select jsonb_build_object('id', c.id, 'name', c.name, 'number', c.number, 'street', c.street, 'postal_code', c.postal_code, 'city', c.city) from public.customers c where c.id = i.customer_id),
    'lines', coalesce((select jsonb_agg(jsonb_build_object(
        'id', l.id, 'line_type', l.line_type, 'entry_date', l.entry_date, 'description', l.description, 'group_label', l.group_label,
        'employee_name', l.employee_name, 'minutes', l.minutes, 'billed_minutes', l.billed_minutes,
        'rate_chf', case when amounts then l.rate_chf else 0 end, 'amount_chf', case when amounts then l.amount_chf else 0 end) order by l.sort, l.entry_date)
      from public.invoice_lines l where l.invoice_id = i.id and (amounts or l.line_type = 'zeit')), '[]')
  ) into res;
  return res;
end $$;
revoke execute on function public.portal_report(uuid) from public, anon;
grant execute on function public.portal_report(uuid) to authenticated;

-- Mitarbeiterverzeichnis nur für Mitarbeitende (Portal erhält Namen nur über portal_* Funktionen)
create or replace function public.staff_directory() returns table (id uuid, full_name text, initials text, job_title text)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.initials, p.job_title from public.profiles p
  where p.kind = 'staff' and p.is_active and public.is_staff()
  order by p.full_name
$$;
