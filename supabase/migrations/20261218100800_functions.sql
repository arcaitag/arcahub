-- =====================================================================
-- Serverseitige Geschäftslogik: Portal, Verrechnung, Wartungen,
-- Erinnerungen, Suche, Kennzahlen
-- =====================================================================

-- ---------------------------------------------------------------------
-- Kundenportal: ausschliesslich eigene Daten, nur freigegebene Felder
-- ---------------------------------------------------------------------
create or replace function public.portal_assert() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_customer_user() or public.my_customer_id() is null then
    raise exception 'Kein Zugriff' using errcode = '42501';
  end if;
end $$;

create or replace function public.portal_is_company_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_customer_user() and public.has_perm('portal.company_tickets')
$$;

create or replace function public.portal_context()
returns table (customer_name text, customer_number text, contact_name text, user_name text, is_company_admin boolean, can_view_reports boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.portal_assert();
  return query
  select c.name, c.number, ct.full_name, p.full_name, public.portal_is_company_admin(), public.has_perm('portal.reports')
  from public.profiles p
  join public.customers c on c.id = p.customer_id
  left join public.contacts ct on ct.id = p.contact_id
  where p.id = auth.uid();
end $$;

create or replace function public.portal_visible_ticket(t public.tickets) returns boolean
language sql stable security definer set search_path = public as $$
  select t.customer_id = public.my_customer_id()
    and t.archived_at is null
    and t.merged_into_id is null
    and (public.portal_is_company_admin() or t.created_by = auth.uid() or (t.contact_id is not null and t.contact_id = public.my_contact_id()))
$$;

create or replace function public.portal_tickets()
returns table (id uuid, number int, subject text, status public.ticket_status, priority public.ticket_priority,
  created_at timestamptz, updated_at timestamptz, contact_name text, assignee_name text, category text, rating smallint)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.portal_assert();
  return query
  select t.id, t.number, t.subject, t.status, t.priority, t.created_at, t.updated_at,
    ct.full_name, pr.full_name, cat.name, t.rating
  from public.tickets t
  left join public.contacts ct on ct.id = t.contact_id
  left join public.profiles pr on pr.id = t.assignee_id
  left join public.ticket_categories cat on cat.id = t.category_id
  where public.portal_visible_ticket(t)
  order by t.updated_at desc;
end $$;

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
        order by m.created_at) from public.ticket_messages m where m.ticket_id = t.id), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('event', e.event, 'field', e.field, 'new_value', e.new_value, 'created_at', e.created_at) order by e.created_at)
        from public.ticket_events e where e.ticket_id = t.id and e.is_public), '[]'),
    'files', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'file_name', f.file_name, 'size_bytes', f.size_bytes, 'created_at', f.created_at) order by f.created_at)
        from public.files f where f.ticket_id = t.id and not f.is_internal), '[]')
  ) into res;
  return res;
end $$;

create or replace function public.portal_create_ticket(p_subject text, p_description text, p_priority public.ticket_priority, p_category uuid)
returns int
language plpgsql security definer set search_path = public as $$
declare
  n int; cid uuid := public.my_customer_id(); ct uuid := public.my_contact_id();
begin
  perform public.portal_assert();
  if length(coalesce(trim(p_subject), '')) < 3 then raise exception 'Betreff ist zu kurz'; end if;
  if p_priority = 'kritisch' then p_priority := 'hoch'; end if; -- Kritisch nur telefonisch/intern
  insert into public.tickets (subject, description, customer_id, contact_id, priority, category_id, source, created_by, requester_email)
  values (left(trim(p_subject), 300), left(p_description, 20000), cid, ct, coalesce(p_priority, 'normal'), p_category, 'portal', auth.uid(),
    (select email from public.profiles where id = auth.uid()))
  returning number into n;
  return n;
end $$;

create or replace function public.portal_reply(p_number int, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare t public.tickets;
begin
  perform public.portal_assert();
  select * into t from public.tickets where number = p_number;
  if not found or not public.portal_visible_ticket(t) then raise exception 'Ticket nicht gefunden'; end if;
  if t.status in ('abgeschlossen','storniert') then raise exception 'Das Ticket ist abgeschlossen. Bitte eröffnen Sie es erneut.'; end if;
  if length(coalesce(trim(p_body), '')) = 0 then raise exception 'Nachricht ist leer'; end if;
  insert into public.ticket_messages (ticket_id, author_id, author_name, author_email, direction, channel, body)
  values (t.id, auth.uid(), (select full_name from public.profiles where id = auth.uid()), (select email from public.profiles where id = auth.uid()),
    'inbound', 'portal', left(p_body, 20000));
end $$;

create or replace function public.portal_reopen(p_number int, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare t public.tickets;
begin
  perform public.portal_assert();
  select * into t from public.tickets where number = p_number;
  if not found or not public.portal_visible_ticket(t) then raise exception 'Ticket nicht gefunden'; end if;
  if t.status not in ('geloest','abgeschlossen') then raise exception 'Nur gelöste Tickets können erneut eröffnet werden'; end if;
  update public.tickets set status = 'in_bearbeitung' where id = t.id;
  insert into public.ticket_messages (ticket_id, author_id, author_name, direction, channel, body)
  values (t.id, auth.uid(), (select full_name from public.profiles where id = auth.uid()), 'inbound', 'portal',
    'Ticket erneut eröffnet: ' || coalesce(nullif(trim(p_reason), ''), '(ohne Begründung)'));
end $$;

create or replace function public.portal_rate(p_number int, p_rating int, p_comment text) returns void
language plpgsql security definer set search_path = public as $$
declare t public.tickets;
begin
  perform public.portal_assert();
  select * into t from public.tickets where number = p_number;
  if not found or not public.portal_visible_ticket(t) then raise exception 'Ticket nicht gefunden'; end if;
  if t.status not in ('geloest','abgeschlossen') then raise exception 'Nur gelöste Tickets können bewertet werden'; end if;
  if p_rating not between 1 and 5 then raise exception 'Ungültige Bewertung'; end if;
  update public.tickets set rating = p_rating, rating_comment = left(p_comment, 2000) where id = t.id;
end $$;

-- Wird vom Server vor dem Hochladen bzw. Herunterladen geprüft
create or replace function public.portal_ticket_id_for_upload(p_number int) returns table (ticket_id uuid, customer_id uuid)
language plpgsql stable security definer set search_path = public as $$
declare t public.tickets;
begin
  perform public.portal_assert();
  select * into t from public.tickets where number = p_number;
  if not found or not public.portal_visible_ticket(t) or t.status in ('abgeschlossen','storniert') then return; end if;
  return query select t.id, t.customer_id;
end $$;

create or replace function public.portal_file(p_file uuid) returns table (storage_path text, file_name text, mime_type text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.portal_assert();
  return query
  select f.storage_path, f.file_name, f.mime_type from public.files f
  where f.id = p_file and not f.is_internal and f.customer_id = public.my_customer_id()
    and (
      (f.ticket_id is not null and exists (select 1 from public.tickets t where t.id = f.ticket_id and public.portal_visible_ticket(t)))
      or (f.document_id is not null and exists (select 1 from public.documents d where d.id = f.document_id and d.shared_with_customer and d.archived_at is null))
    );
end $$;

create or replace function public.portal_documents(p_query text default null)
returns table (id uuid, title text, space text, folder_name text, updated_at timestamptz, tags text[])
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.portal_assert();
  return query
  select d.id, d.title, d.space, f.name, d.updated_at, d.tags
  from public.documents d left join public.doc_folders f on f.id = d.folder_id
  where d.shared_with_customer and d.archived_at is null
    and ((d.space = 'customer' and d.customer_id = public.my_customer_id()) or d.space = 'kb')
    and (p_query is null or p_query = '' or d.search @@ websearch_to_tsquery('german', p_query) or d.title ilike '%' || p_query || '%')
  order by d.space, d.title;
end $$;

create or replace function public.portal_document(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  perform public.portal_assert();
  select jsonb_build_object('id', d.id, 'title', d.title, 'content', d.content, 'updated_at', d.updated_at, 'space', d.space)
  into r from public.documents d
  where d.id = p_id and d.shared_with_customer and d.archived_at is null
    and ((d.space = 'customer' and d.customer_id = public.my_customer_id()) or d.space = 'kb');
  return r;
end $$;

create or replace function public.portal_reports()
returns table (id uuid, number text, period_start date, period_end date, total_minutes int, total_chf numeric, with_amounts boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.portal_assert();
  if not public.has_perm('portal.reports') then return; end if;
  return query
  select i.id, i.number, i.period_start, i.period_end, i.total_minutes,
    case when i.released_with_amounts then i.total_chf else null end,
    i.released_with_amounts
  from public.invoices i
  where i.customer_id = public.my_customer_id() and i.released_to_customer and i.status in ('freigegeben','verrechnet')
  order by i.period_end desc;
end $$;

create or replace function public.portal_categories() returns table (id uuid, name text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.portal_assert();
  return query select c.id, c.name from public.ticket_categories c where c.is_active order by c.sort, c.name;
end $$;

-- Name der Mitarbeitenden für Anzeigen (z.B. Zuständig)
create or replace function public.staff_directory() returns table (id uuid, full_name text, initials text, job_title text)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.initials, p.job_title from public.profiles p
  where p.kind = 'staff' and p.is_active and (public.is_staff() or public.is_customer_user())
  order by p.full_name
$$;

-- ---------------------------------------------------------------------
-- Verrechnung
-- ---------------------------------------------------------------------
create or replace function public.billing_assert() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_staff() and public.has_perm('finance.billing')) then
    raise exception 'Keine Berechtigung für die Verrechnung' using errcode = '42501';
  end if;
end $$;

create or replace function public.billing_create_draft(p_customer uuid, p_from date, p_to date, p_group_by text default 'ticket', p_include_flat boolean default true)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  s public.billing_settings;
  cb public.customer_billing;
  inv_id uuid;
  step int; mode text; mini int;
  e record;
  billed int; amount numeric; sort_i int := 0;
  sub numeric := 0; flat numeric := 0; exp numeric := 0; trav numeric := 0; mins int := 0;
  vat numeric;
begin
  perform public.billing_assert();
  if p_to < p_from then raise exception 'Ungültiger Zeitraum'; end if;
  select * into s from public.billing_settings limit 1;
  select * into cb from public.customer_billing where customer_id = p_customer;
  step := coalesce(cb.rounding_minutes, s.rounding_minutes);
  mode := coalesce(cb.rounding_mode, s.rounding_mode);
  mini := coalesce(cb.minimum_minutes, s.minimum_minutes);

  insert into public.invoices (number, customer_id, period_start, period_end, group_by, vat_rate, rounding_minutes, rounding_mode, created_by)
  values (s.invoice_prefix || '-' || nextval('public.invoice_number_seq'), p_customer, p_from, p_to, p_group_by, s.vat_rate, step, mode, auth.uid())
  returning id into inv_id;

  perform set_config('arca.billing_bypass', 'on', true);
  for e in
    select te.*, a.rate_chf, a.amount_chf, a.travel_amount_chf, p.full_name as employee,
      case p_group_by
        when 'ticket' then coalesce(public.ticket_ref(t.number) || ' ' || t.subject, 'Ohne Ticket')
        when 'projekt' then coalesce(pj.number || ' ' || pj.name, 'Ohne Projekt')
        when 'kategorie' then coalesce(sc.name, 'Ohne Kategorie')
        else null end as grp
    from public.time_entries te
    join public.time_entry_amounts a on a.time_entry_id = te.id
    join public.profiles p on p.id = te.user_id
    left join public.tickets t on t.id = te.ticket_id
    left join public.projects pj on pj.id = te.project_id
    left join public.service_categories sc on sc.id = te.service_category_id
    where te.customer_id = p_customer and te.entry_date between p_from and p_to
      and te.billable and te.billing_status = 'offen'
      and not exists (select 1 from public.invoice_lines l where l.time_entry_id = te.id)
    order by grp nulls last, te.entry_date, te.start_time nulls last
  loop
    sort_i := sort_i + 1;
    billed := public.round_minutes(e.duration_minutes, step, mode, mini);
    amount := round(e.rate_chf * billed / 60.0, 2);
    insert into public.invoice_lines (invoice_id, time_entry_id, line_type, entry_date, description, group_label, employee_name, minutes, billed_minutes, rate_chf, amount_chf, sort)
    values (inv_id, e.id, 'zeit', e.entry_date, e.activity, e.grp, e.employee, e.duration_minutes, billed, e.rate_chf, amount, sort_i);
    sub := sub + amount; mins := mins + billed;
    if e.expenses_chf > 0 then
      sort_i := sort_i + 1;
      insert into public.invoice_lines (invoice_id, line_type, entry_date, description, group_label, employee_name, amount_chf, sort)
      values (inv_id, 'spesen', e.entry_date, coalesce(e.expenses_note, 'Spesen'), e.grp, e.employee, e.expenses_chf, sort_i);
      exp := exp + e.expenses_chf;
    end if;
    if e.travel_minutes > 0 and coalesce(cb.travel_billable, true) then
      sort_i := sort_i + 1;
      insert into public.invoice_lines (invoice_id, line_type, entry_date, description, group_label, employee_name, minutes, billed_minutes, rate_chf, amount_chf, sort)
      values (inv_id, 'reise', e.entry_date, 'Reisezeit', e.grp, e.employee, e.travel_minutes, e.travel_minutes,
        s.travel_rate_chf, coalesce(cb.travel_flat_chf, e.travel_amount_chf), sort_i);
      trav := trav + coalesce(cb.travel_flat_chf, e.travel_amount_chf);
    end if;
    update public.time_entries set billing_status = 'freigegeben' where id = e.id;
  end loop;

  if p_include_flat and coalesce(cb.monthly_flat_chf, 0) > 0 then
    flat := cb.monthly_flat_chf * greatest(1, (extract(year from age(p_to + 1, p_from)) * 12 + extract(month from age(p_to + 1, p_from)))::int);
    sort_i := sort_i + 1;
    insert into public.invoice_lines (invoice_id, line_type, description, amount_chf, sort)
    values (inv_id, 'pauschale', 'Monatspauschale Supportvertrag', flat, sort_i);
  end if;

  vat := round((sub + flat + exp + trav) * s.vat_rate / 100, 2);
  update public.invoices set subtotal_chf = sub, flat_fee_chf = flat, expenses_chf = exp, travel_chf = trav,
    vat_chf = vat, total_chf = sub + flat + exp + trav + vat, total_minutes = mins
  where id = inv_id;
  perform set_config('arca.billing_bypass', 'off', true);
  return inv_id;
end $$;

create or replace function public.billing_recalc(p_invoice uuid) returns void
language plpgsql security definer set search_path = public as $$
declare i public.invoices; sub numeric; flat numeric; exp numeric; trav numeric; corr numeric; mins int;
begin
  select * into i from public.invoices where id = p_invoice;
  select coalesce(sum(amount_chf) filter (where line_type = 'zeit'), 0), coalesce(sum(amount_chf) filter (where line_type = 'pauschale'), 0),
    coalesce(sum(amount_chf) filter (where line_type = 'spesen'), 0), coalesce(sum(amount_chf) filter (where line_type = 'reise'), 0),
    coalesce(sum(amount_chf) filter (where line_type = 'korrektur'), 0), coalesce(sum(billed_minutes) filter (where line_type = 'zeit'), 0)
  into sub, flat, exp, trav, corr, mins from public.invoice_lines where invoice_id = p_invoice;
  update public.invoices set subtotal_chf = sub + corr, flat_fee_chf = flat, expenses_chf = exp, travel_chf = trav,
    vat_chf = round((sub + corr + flat + exp + trav) * i.vat_rate / 100, 2),
    total_chf = sub + corr + flat + exp + trav + round((sub + corr + flat + exp + trav) * i.vat_rate / 100, 2),
    total_minutes = mins, updated_at = now()
  where id = p_invoice;
end $$;
revoke execute on function public.billing_recalc(uuid) from public, anon, authenticated;

create or replace function public.billing_remove_line(p_line uuid) returns void
language plpgsql security definer set search_path = public as $$
declare l public.invoice_lines; st text;
begin
  perform public.billing_assert();
  select * into l from public.invoice_lines where id = p_line;
  select status into st from public.invoices where id = l.invoice_id;
  if st <> 'entwurf' then raise exception 'Nur Entwürfe können bearbeitet werden'; end if;
  perform set_config('arca.billing_bypass', 'on', true);
  if l.time_entry_id is not null then update public.time_entries set billing_status = 'offen' where id = l.time_entry_id; end if;
  delete from public.invoice_lines where id = p_line;
  perform public.billing_recalc(l.invoice_id);
  perform set_config('arca.billing_bypass', 'off', true);
end $$;

create or replace function public.billing_set_status(p_invoice uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare i public.invoices;
begin
  perform public.billing_assert();
  select * into i from public.invoices where id = p_invoice for update;
  if not found then raise exception 'Rapport nicht gefunden'; end if;
  perform set_config('arca.billing_bypass', 'on', true);
  if p_status = 'freigegeben' and i.status = 'entwurf' then
    update public.invoices set status = 'freigegeben', approved_by = auth.uid(), approved_at = now(), updated_at = now() where id = p_invoice;
  elsif p_status = 'entwurf' and i.status = 'freigegeben' then
    update public.invoices set status = 'entwurf', approved_by = null, approved_at = null, updated_at = now() where id = p_invoice;
  elsif p_status = 'verrechnet' and i.status = 'freigegeben' then
    update public.invoices set status = 'verrechnet', booked_at = now(), updated_at = now() where id = p_invoice;
    update public.time_entries set billing_status = 'verrechnet'
      where id in (select time_entry_id from public.invoice_lines where invoice_id = p_invoice and time_entry_id is not null);
  elsif p_status = 'storniert' and i.status in ('entwurf','freigegeben') then
    update public.time_entries set billing_status = 'offen'
      where id in (select time_entry_id from public.invoice_lines where invoice_id = p_invoice and time_entry_id is not null);
    delete from public.invoice_lines where invoice_id = p_invoice and time_entry_id is not null;
    update public.invoices set status = 'storniert', updated_at = now() where id = p_invoice;
  else
    raise exception 'Statuswechsel von % nach % ist nicht zulässig', i.status, p_status;
  end if;
  perform set_config('arca.billing_bypass', 'off', true);
end $$;

create or replace function public.billing_add_correction(p_invoice uuid, p_reason text, p_amount numeric) returns void
language plpgsql security definer set search_path = public as $$
declare i public.invoices;
begin
  perform public.billing_assert();
  select * into i from public.invoices where id = p_invoice;
  if i.status = 'storniert' then raise exception 'Stornierter Rapport'; end if;
  if length(coalesce(trim(p_reason), '')) < 3 then raise exception 'Begründung erforderlich'; end if;
  insert into public.invoice_corrections (invoice_id, reason, amount_chf, created_by) values (p_invoice, p_reason, p_amount, auth.uid());
  insert into public.invoice_lines (invoice_id, line_type, description, amount_chf, sort)
  values (p_invoice, 'korrektur', 'Korrektur: ' || p_reason, p_amount, 9999);
  perform public.billing_recalc(p_invoice);
end $$;

create or replace function public.billing_release(p_invoice uuid, p_release boolean, p_with_amounts boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.billing_assert();
  update public.invoices set released_to_customer = p_release, released_with_amounts = p_with_amounts, updated_at = now()
  where id = p_invoice and status in ('freigegeben','verrechnet');
  if not found then raise exception 'Nur freigegebene Rapporte können dem Kunden bereitgestellt werden'; end if;
end $$;

create or replace function public.billing_update_notes(p_invoice uuid, p_notes text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.billing_assert();
  update public.invoices set notes = p_notes, updated_at = now() where id = p_invoice;
end $$;

-- ---------------------------------------------------------------------
-- Wartungen: Tickets automatisch erzeugen (pg_cron, täglich)
-- ---------------------------------------------------------------------
create or replace function public.generate_maintenance_tickets(p_until date default null) returns int
language plpgsql security definer set search_path = public as $$
declare
  p public.maintenance_plans;
  due date; cnt int := 0; run_id uuid; tid uuid; item jsonb; i int; a uuid;
  horizon date;
begin
  for p in select * from public.maintenance_plans where is_active for update skip locked loop
    horizon := coalesce(p_until, public.ch_today()) + p.lead_days;
    due := p.next_due;
    while due <= horizon loop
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
        cnt := cnt + 1;
      end if;
      due := public.next_interval_date(due, p.interval_unit, p.interval_count);
      if p.skip_weekends and p.interval_unit = 'taeglich' then
        while extract(isodow from due) in (6, 7) loop due := due + 1; end loop;
      end if;
    end loop;
    update public.maintenance_plans set next_due = due, last_generated_at = case when cnt > 0 then now() else last_generated_at end where id = p.id;
  end loop;
  return cnt;
end $$;
revoke execute on function public.generate_maintenance_tickets(date) from public, anon, authenticated;

create or replace function public.run_maintenance_now() returns int
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_perm('maintenance.manage') then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  return public.generate_maintenance_tickets(null);
end $$;

-- ---------------------------------------------------------------------
-- Erinnerungen (Verträge, Kündigungsfristen, Garantie, Dokumentation, Wiedervorlagen)
-- ---------------------------------------------------------------------
create table public.reminder_log (
  key text primary key,
  created_at timestamptz not null default now()
);
alter table public.reminder_log enable row level security;

create or replace function public._remind_once(p_key text, p_user uuid, p_kind text, p_title text, p_body text, p_link text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_user is null then return; end if;
  insert into public.reminder_log (key) values (p_key) on conflict do nothing;
  if found then
    insert into public.notifications (user_id, kind, title, body, link) values (p_user, p_kind, p_title, p_body, p_link);
  end if;
end $$;
revoke execute on function public._remind_once(text, uuid, text, text, text, text) from public;

create or replace function public.generate_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare
  r record; cnt int := 0; today date := public.ch_today();
begin
  -- Kündigungsfristen und Vertragsende
  for r in
    select c.*, cu.name as customer_name, coalesce(c.responsible_id, cu.account_manager_id) as uid
    from public.contracts c join public.customers cu on cu.id = c.customer_id
    where c.status = 'aktiv' and (
      (c.notice_deadline is not null and c.notice_deadline between today and today + c.reminder_days)
      or (c.end_date is not null and c.end_date between today and today + c.reminder_days))
  loop
    if r.notice_deadline is not null and r.notice_deadline between today and today + r.reminder_days then
      perform public._remind_once('kuendigung:' || r.id || ':' || r.notice_deadline, r.uid, 'vertrag',
        'Kündigungsfrist ' || to_char(r.notice_deadline, 'DD.MM.YYYY'), r.title || ' – ' || r.customer_name, '/vertraege?id=' || r.id);
    end if;
    if r.end_date between today and today + r.reminder_days then
      perform public._remind_once('ablauf:' || r.id || ':' || r.end_date, r.uid, 'vertrag',
        'Vertragsablauf ' || to_char(r.end_date, 'DD.MM.YYYY'), r.title || ' – ' || r.customer_name, '/vertraege?id=' || r.id);
    end if;
    cnt := cnt + 1;
  end loop;
  -- Lizenzerneuerungen
  for r in
    select l.*, cu.name as customer_name, cu.account_manager_id as uid from public.licenses l join public.customers cu on cu.id = l.customer_id
    where l.renewal_date between today and today + 30
  loop
    perform public._remind_once('lizenz:' || r.id || ':' || r.renewal_date, r.uid, 'lizenz',
      'Lizenzerneuerung ' || to_char(r.renewal_date, 'DD.MM.YYYY'), r.product || ' – ' || r.customer_name, '/lizenzen?id=' || r.id);
    cnt := cnt + 1;
  end loop;
  -- Garantieablauf
  for r in
    select a.*, cu.name as customer_name, cu.account_manager_id as uid from public.assets a join public.customers cu on cu.id = a.customer_id
    where a.archived_at is null and a.warranty_until between today and today + 30
  loop
    perform public._remind_once('garantie:' || r.id || ':' || r.warranty_until, r.uid, 'inventar',
      'Garantie läuft ab: ' || r.name, r.customer_name || ', ' || to_char(r.warranty_until, 'DD.MM.YYYY'), '/inventar/' || r.id);
    cnt := cnt + 1;
  end loop;
  -- Dokumentation fehlt oder Überprüfung fällig (monatlich je Kunde)
  for r in
    select s.customer_id, cu.name as customer_name, cu.account_manager_id as uid,
      count(*) filter (where s.status = 'fehlt') as missing, count(*) filter (where s.status = 'ueberpruefung') as review
    from public.doc_requirement_status s join public.customers cu on cu.id = s.customer_id
    group by s.customer_id, cu.name, cu.account_manager_id
    having count(*) filter (where s.status in ('fehlt','ueberpruefung')) > 0
  loop
    perform public._remind_once('doku:' || r.customer_id || ':' || to_char(today, 'YYYY-MM'), r.uid, 'dokumentation',
      'Dokumentation unvollständig: ' || r.customer_name, r.missing || ' fehlend, ' || r.review || ' Überprüfung fällig', '/kunden/' || r.customer_id || '/dokumentation');
    cnt := cnt + 1;
  end loop;
  -- Wiedervorlagen
  for r in
    select t.* from public.tickets t
    where t.follow_up_at is not null and t.follow_up_at <= now() and t.archived_at is null
      and t.status not in ('abgeschlossen','storniert')
  loop
    perform public._remind_once('wiedervorlage:' || r.id || ':' || r.follow_up_at, coalesce(r.assignee_id, r.created_by), 'wiedervorlage',
      'Wiedervorlage ' || public.ticket_ref(r.number), coalesce(r.follow_up_note, r.subject), '/tickets/' || r.number);
    cnt := cnt + 1;
  end loop;
  return cnt;
end $$;
revoke execute on function public.generate_reminders() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Globale Suche (läuft mit den Rechten des Benutzers -> RLS filtert)
-- ---------------------------------------------------------------------
create or replace function public.global_search(q text, max_per_group int default 6)
returns table (kind text, id text, title text, subtitle text, href text, rank real)
language plpgsql stable security invoker set search_path = public, extensions as $$
declare
  pat text := '%' || replace(replace(trim(q), '%', ''), '_', '\_') || '%';
  tsq tsquery;
  num int;
begin
  if length(trim(coalesce(q, ''))) < 2 or not public.is_staff() then return; end if;
  begin tsq := websearch_to_tsquery('german', q); exception when others then tsq := null; end;
  num := nullif(regexp_replace(q, '\D', '', 'g'), '')::int;

  return query (select 'kunde', c.id::text, c.name, c.number || coalesce(' · ' || c.city, ''), '/kunden/' || c.id, similarity(c.name, q)
    from public.customers c where c.archived_at is null and (c.name ilike pat or c.number ilike pat or c.short_name ilike pat or q = any(c.domains))
    order by similarity(c.name, q) desc limit max_per_group);

  return query (select 'kontakt', ct.id::text, ct.full_name, coalesce(ct.email, '') || ' · ' || cu.name, '/kunden/' || ct.customer_id || '/ansprechpartner', similarity(ct.full_name, q)
    from public.contacts ct join public.customers cu on cu.id = ct.customer_id
    where ct.archived_at is null and (ct.full_name ilike pat or ct.email ilike pat or ct.phone ilike pat or ct.mobile ilike pat)
    order by similarity(ct.full_name, q) desc limit max_per_group);

  return query (select 'ticket', t.id::text, public.ticket_ref(t.number) || ' ' || t.subject, cu.name, '/tickets/' || t.number,
      case when t.number = num then 2 else coalesce(ts_rank(t.search, tsq), 0) + similarity(t.subject, q) end
    from public.tickets t join public.customers cu on cu.id = t.customer_id
    where t.number = num or t.subject ilike pat or (tsq is not null and t.search @@ tsq)
    order by 6 desc limit max_per_group);

  return query (select case when d.space = 'kb' then 'wissen' else 'dokument' end, d.id::text, d.title,
      coalesce(cu.name, 'Wissensdatenbank') || coalesce(' · ' || f.name, ''),
      case when d.space = 'kb' then '/wissen/' || d.id else '/dokumentation/' || d.id end,
      coalesce(ts_rank(d.search, tsq), 0) + similarity(d.title, q)
    from public.documents d left join public.customers cu on cu.id = d.customer_id left join public.doc_folders f on f.id = d.folder_id
    where d.archived_at is null and (d.title ilike pat or (tsq is not null and d.search @@ tsq) or q = any(d.tags))
    order by 6 desc limit max_per_group * 2);

  return query (select 'geraet', a.id::text, a.name, a.inventory_number || ' · ' || coalesce(host(a.ip_address), a.serial_number, '') || ' · ' || cu.name, '/inventar/' || a.id,
      case when host(a.ip_address) = trim(q) or a.serial_number ilike trim(q) then 2 else similarity(a.name, q) end
    from public.assets a join public.customers cu on cu.id = a.customer_id
    where a.archived_at is null and (a.name ilike pat or a.serial_number ilike pat or a.inventory_number ilike pat or host(a.ip_address) like replace(pat, '\_', '_')
      or a.mac_address::text ilike pat or a.model ilike pat)
    order by 6 desc limit max_per_group);

  return query (select 'projekt', p.id::text, p.name, p.number || ' · ' || cu.name, '/projekte/' || p.id, similarity(p.name, q)
    from public.projects p join public.customers cu on cu.id = p.customer_id
    where p.archived_at is null and (p.name ilike pat or p.number ilike pat)
    order by 6 desc limit max_per_group);

  return query (select 'vertrag', c.id::text, c.title, coalesce(c.provider || ' · ', '') || cu.name, '/vertraege?id=' || c.id, similarity(c.title, q)
    from public.contracts c join public.customers cu on cu.id = c.customer_id
    where c.title ilike pat or c.provider ilike pat or c.reference ilike pat
    order by 6 desc limit max_per_group);
end $$;

-- ---------------------------------------------------------------------
-- Finanzkennzahlen – nur mit Finanzrecht, Prüfung in der Funktion
-- ---------------------------------------------------------------------
create or replace function public.finance_overview(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare res jsonb;
begin
  if not (public.is_staff() and public.has_perm('finance.reports')) then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  with te as (
    select t.*, a.amount_chf, a.travel_amount_chf from public.time_entries t
    left join public.time_entry_amounts a on a.time_entry_id = t.id
    where t.entry_date between p_from and p_to
  )
  select jsonb_build_object(
    'billable_minutes', coalesce(sum(duration_minutes) filter (where billable), 0),
    'nonbillable_minutes', coalesce(sum(duration_minutes) filter (where not billable), 0),
    'invoiced_chf', coalesce(sum(amount_chf) filter (where billing_status = 'verrechnet'), 0),
    'uninvoiced_chf', coalesce(sum(amount_chf) filter (where billable and billing_status in ('offen','freigegeben')), 0),
    'total_chf', coalesce(sum(amount_chf), 0),
    'by_customer', (select coalesce(jsonb_agg(x order by x.amount desc), '[]') from (
        select c.name, sum(te2.duration_minutes) as minutes, coalesce(sum(te2.amount_chf), 0) as amount
        from te te2 join public.customers c on c.id = te2.customer_id where not c.is_internal group by c.name) x),
    'by_employee', (select coalesce(jsonb_agg(x order by x.amount desc), '[]') from (
        select p.full_name as name, sum(te2.duration_minutes) as minutes,
          sum(te2.duration_minutes) filter (where te2.billable) as billable_minutes, coalesce(sum(te2.amount_chf), 0) as amount
        from te te2 join public.profiles p on p.id = te2.user_id group by p.full_name) x),
    'monthly', (select coalesce(jsonb_agg(x order by x.month), '[]') from (
        select to_char(date_trunc('month', te2.entry_date), 'YYYY-MM') as month, coalesce(sum(te2.amount_chf), 0) as amount,
          sum(te2.duration_minutes) filter (where te2.billable) as billable_minutes, sum(te2.duration_minutes) filter (where not te2.billable) as nonbillable_minutes
        from te te2 group by 1) x)
  ) into res from te;
  return res;
end $$;

create or replace function public.contract_profitability(p_from date, p_to date)
returns table (contract_id uuid, title text, customer_name text, monthly_price numeric, months numeric, revenue numeric, minutes int, effort_value numeric, margin numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_staff() and public.has_perm('finance.reports') and public.has_perm('finance.contracts.view')) then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  return query
  with m as (select greatest(1, round(((p_to - p_from) + 1) / 30.4, 1)) as months)
  select c.id, c.title, cu.name,
    case f.billing_interval when 'jaehrlich' then f.price_chf / 12 when 'quartalsweise' then f.price_chf / 3 else f.price_chf end,
    m.months,
    round(coalesce(case f.billing_interval when 'jaehrlich' then f.price_chf / 12 when 'quartalsweise' then f.price_chf / 3 else f.price_chf end, 0) * m.months, 2),
    coalesce(x.minutes, 0)::int,
    coalesce(x.value, 0),
    round(coalesce(case f.billing_interval when 'jaehrlich' then f.price_chf / 12 when 'quartalsweise' then f.price_chf / 3 else f.price_chf end, 0) * m.months - coalesce(x.value, 0), 2)
  from public.contracts c
  join public.customers cu on cu.id = c.customer_id
  left join public.contract_financials f on f.contract_id = c.id
  cross join m
  left join lateral (
    select sum(t.duration_minutes) as minutes,
      sum(round(public.resolve_rate_value(t.customer_id, t.service_category_id, t.entry_date) * t.duration_minutes / 60.0, 2)) as value
    from public.time_entries t
    where t.customer_id = c.customer_id and t.entry_date between p_from and p_to and not t.billable
  ) x on true
  where c.type in ('support','wartung') and c.status = 'aktiv';
end $$;

create or replace function public.resolve_rate_value(p_customer uuid, p_category uuid, p_date date) returns numeric
language sql stable security definer set search_path = public as $$
  select rate from public.resolve_rate(p_customer, p_category, p_date)
$$;
revoke execute on function public.resolve_rate_value(uuid, uuid, date) from public, anon, authenticated;

-- Durchschnittliche Reaktions- und Lösungszeit (keine Finanzdaten)
create or replace function public.ticket_kpis(p_from date, p_to date) returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'avg_response_minutes', round(avg(extract(epoch from (first_response_at - created_at)) / 60) filter (where first_response_at is not null)),
    'avg_resolution_minutes', round(avg(extract(epoch from (resolved_at - created_at)) / 60) filter (where resolved_at is not null)),
    'sla_breaches', count(*) filter (where (resolved_at is not null and due_at is not null and resolved_at > due_at) or (resolved_at is null and due_at < now() and status not in ('geloest','abgeschlossen','storniert'))),
    'created', count(*),
    'resolved', count(*) filter (where resolved_at is not null),
    'avg_rating', round(avg(rating), 2)
  )
  from public.tickets where created_at::date between p_from and p_to and archived_at is null
$$;

-- ---------------------------------------------------------------------
-- Profil bei neuer Anmeldung anlegen
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  dom text := lower(split_part(new.email, '@', 2));
  default_role uuid;
  sso boolean := coalesce(new.raw_app_meta_data ->> 'provider', '') = 'azure';
  invited_kind text := new.raw_app_meta_data ->> 'arca_kind';
  invited_role text := new.raw_app_meta_data ->> 'arca_role';
begin
  if invited_kind is not null then
    -- Durch Administratoren eingeladen (Metadaten serverseitig gesetzt)
    insert into public.profiles (id, kind, email, full_name, role_id, is_active, customer_id, contact_id)
    values (new.id, invited_kind, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''),
      (select id from public.roles where key = invited_role), true,
      nullif(new.raw_app_meta_data ->> 'arca_customer_id', '')::uuid, nullif(new.raw_app_meta_data ->> 'arca_contact_id', '')::uuid)
    on conflict (id) do nothing;
  elsif sso and dom = any ((select sso_domains from public.app_settings limit 1)) then
    -- Microsoft-SSO der eigenen Domäne: aktives IT-Mitarbeiterprofil OHNE Finanzrechte
    select id into default_role from public.roles where key = 'it_mitarbeiter';
    insert into public.profiles (id, kind, email, full_name, role_id, is_active)
    values (new.id, 'staff', new.email, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), default_role, true)
    on conflict (id) do nothing;
  else
    -- Unbekannte Anmeldungen bleiben gesperrt, bis ein Admin freigibt
    insert into public.profiles (id, kind, email, full_name, is_active)
    values (new.id, 'pending', new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''), false)
    on conflict (id) do nothing;
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Ausführungsrechte: standardmässig entzogen, nur explizit freigegeben
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
revoke execute on function public.generate_maintenance_tickets(date) from authenticated;
revoke execute on function public.generate_reminders() from authenticated;
revoke execute on function public.billing_recalc(uuid) from authenticated;
revoke execute on function public._create_folder_tree(uuid, uuid, jsonb) from authenticated;
revoke execute on function public._remind_once(text, uuid, text, text, text, text) from authenticated;
revoke execute on function public.notify(uuid, text, text, text, text) from authenticated;
revoke execute on function public.resolve_rate(uuid, uuid, date) from authenticated;
revoke execute on function public.resolve_rate_value(uuid, uuid, date) from authenticated;
revoke execute on function public.handle_new_user() from authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;
