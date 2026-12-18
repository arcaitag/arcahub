-- Tickets zusammenführen und Freigabe von Dateien für Kunden

create or replace function public.merge_tickets(p_source uuid, p_target_number int) returns int
language plpgsql security definer set search_path = public as $$
declare s public.tickets; t public.tickets;
begin
  if not (public.is_staff() and public.has_perm('tickets.edit')) then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  select * into s from public.tickets where id = p_source;
  select * into t from public.tickets where number = p_target_number;
  if s.id is null or t.id is null or not public.can_access_ticket(s.id) or not public.can_access_ticket(t.id) then
    raise exception 'Ticket nicht gefunden';
  end if;
  if s.id = t.id then raise exception 'Ein Ticket kann nicht mit sich selbst zusammengeführt werden'; end if;
  if s.customer_id <> t.customer_id then raise exception 'Tickets verschiedener Kunden können nicht zusammengeführt werden'; end if;
  if t.merged_into_id is not null then raise exception 'Zielticket wurde bereits zusammengeführt'; end if;

  update public.ticket_messages set ticket_id = t.id where ticket_id = s.id;
  update public.ticket_notes set ticket_id = t.id where ticket_id = s.id;
  update public.files set ticket_id = t.id where ticket_id = s.id;
  update public.ticket_checklist_items set ticket_id = t.id where ticket_id = s.id;
  insert into public.ticket_assets (ticket_id, asset_id) select t.id, asset_id from public.ticket_assets where ticket_id = s.id on conflict do nothing;
  update public.time_entries set ticket_id = t.id where ticket_id = s.id and billing_status <> 'verrechnet';
  update public.email_messages set ticket_id = t.id where ticket_id = s.id;
  update public.tickets set parent_id = t.id where parent_id = s.id;

  update public.tickets set merged_into_id = t.id, status = 'abgeschlossen' where id = s.id;
  insert into public.ticket_notes (ticket_id, author_id, body)
  values (t.id, auth.uid(), 'Zusammengeführt mit ' || public.ticket_ref(s.number) || ': ' || s.subject);
  insert into public.ticket_events (ticket_id, actor_id, event, new_value) values
    (t.id, auth.uid(), 'zusammengefuehrt', public.ticket_ref(s.number)),
    (s.id, auth.uid(), 'zusammengefuehrt_in', public.ticket_ref(t.number));
  return t.number;
end $$;

create or replace function public.set_file_shared(p_file uuid, p_shared boolean) returns void
language plpgsql security definer set search_path = public as $$
declare f public.files;
begin
  select * into f from public.files where id = p_file;
  if f.id is null or not (public.is_staff() and public.can_access_customer(f.customer_id)) then
    raise exception 'Datei nicht gefunden';
  end if;
  if f.ticket_id is not null and not public.has_perm('tickets.edit') then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if f.document_id is not null and not (public.has_perm('docs.edit') and public.can_access_document(f.document_id)) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if f.ticket_id is null and f.document_id is null then raise exception 'Nur Ticket- und Dokumentdateien können freigegeben werden'; end if;
  update public.files set is_internal = not p_shared where id = p_file;
end $$;

revoke execute on function public.merge_tickets(uuid, int) from public, anon;
revoke execute on function public.set_file_shared(uuid, boolean) from public, anon;
grant execute on function public.merge_tickets(uuid, int) to authenticated;
grant execute on function public.set_file_shared(uuid, boolean) to authenticated;
