-- Verrechnung: Inklusivstunden (Kontingent) im Rapport abziehen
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
  months int; incl_min int; incl_amt numeric;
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

  -- Inklusivstunden (Kontingent) aus Kundenvereinbarung abziehen
  months := greatest(1, (extract(year from age(p_to + 1, p_from)) * 12 + extract(month from age(p_to + 1, p_from)))::int);
  if coalesce(cb.included_hours, 0) > 0 and mins > 0 then
    incl_min := least(mins, round(cb.included_hours * 60 * months)::int);
    incl_amt := round(sub * incl_min / mins, 2);
    sort_i := sort_i + 1;
    insert into public.invoice_lines (invoice_id, line_type, description, minutes, billed_minutes, amount_chf, sort)
    values (inv_id, 'korrektur', 'Kontingent: ' || trim(to_char(incl_min / 60.0, 'FM999990.00')) || ' h inklusive', 0, 0, -incl_amt, sort_i);
    sub := sub - incl_amt;
  end if;

  vat := round((sub + flat + exp + trav) * s.vat_rate / 100, 2);
  update public.invoices set subtotal_chf = sub, flat_fee_chf = flat, expenses_chf = exp, travel_chf = trav,
    vat_chf = vat, total_chf = sub + flat + exp + trav + vat, total_minutes = mins
  where id = inv_id;
  perform set_config('arca.billing_bypass', 'off', true);
  return inv_id;
end $$;

