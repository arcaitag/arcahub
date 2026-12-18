-- =====================================================================
-- MFA-Durchsetzung, Benutzerverwaltung, Dateispeicher-Policies, E-Mail-Eingang
-- =====================================================================

alter table public.app_settings add column mfa_required boolean not null default false;
alter table public.profiles add column must_change_password boolean not null default false;

-- MFA: Wenn verlangt, gelten Sitzungen nur mit AAL2 (TOTP) oder über Microsoft-SSO als gültig.
create or replace function public.mfa_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select not coalesce((select mfa_required from public.app_settings limit 1), false)
    or coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    or exists (select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) m where m ->> 'method' in ('oauth','sso/saml'))
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select kind = 'staff' from public.profiles where id = auth.uid() and is_active), false) and public.mfa_ok()
$$;

create or replace function public.is_customer_user() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select kind = 'customer' from public.profiles where id = auth.uid() and is_active), false) and public.mfa_ok()
$$;

-- Angemeldeter Benutzer mit Profil, Rolle und Berechtigungen (für den Server)
create or replace function public.session_info() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'email', p.email, 'full_name', p.full_name, 'initials', p.initials, 'kind', p.kind,
    'is_active', p.is_active, 'role_key', r.key, 'role_name', r.name, 'job_title', p.job_title,
    'customer_id', p.customer_id, 'contact_id', p.contact_id, 'theme', p.theme,
    'sidebar_collapsed', p.sidebar_collapsed, 'dashboard_layout', p.dashboard_layout,
    'must_change_password', p.must_change_password,
    'mfa_ok', public.mfa_ok(),
    'mfa_required', coalesce((select mfa_required from public.app_settings limit 1), false),
    'permissions', public.my_permissions()
  )
  from public.profiles p left join public.roles r on r.id = p.role_id
  where p.id = auth.uid()
$$;

-- ---------------------------------------------------------------------
-- Benutzer anlegen (Mitarbeitende und Kundenbenutzer) mit Initialpasswort
-- ---------------------------------------------------------------------
create or replace function public.admin_create_user(p_email text, p_full_name text, p_role_key text, p_password text,
  p_customer uuid default null, p_contact uuid default null) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare
  r public.roles; new_id uuid := gen_random_uuid();
begin
  if not public.has_perm('admin.users') then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  select * into r from public.roles where key = p_role_key;
  if not found then raise exception 'Unbekannte Rolle'; end if;
  if exists (select 1 from public.role_permissions where role_id = r.id and permission_key = 'admin.permissions') and not public.has_perm('admin.permissions') then
    raise exception 'Keine Berechtigung, diese Rolle zu vergeben';
  end if;
  if r.kind = 'customer' and p_customer is null then raise exception 'Kundenbenutzer benötigen einen Kunden'; end if;
  if length(coalesce(p_password, '')) < 12 then raise exception 'Das Initialpasswort muss mindestens 12 Zeichen lang sein'; end if;
  if exists (select 1 from auth.users where lower(email) = lower(trim(p_email))) then raise exception 'E-Mail-Adresse bereits vorhanden'; end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', new_id, 'authenticated', 'authenticated', lower(trim(p_email)),
    crypt(p_password, gen_salt('bf')), now(),
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'arca_kind', r.kind, 'arca_role', r.key,
      'arca_customer_id', p_customer, 'arca_contact_id', p_contact),
    jsonb_build_object('full_name', p_full_name), now(), now(), '', '', '', '');
  insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), new_id::text, new_id, jsonb_build_object('sub', new_id, 'email', lower(trim(p_email)), 'email_verified', true), 'email', null, now(), now());
  update public.profiles set must_change_password = true where id = new_id;
  return new_id;
end $$;

create or replace function public.clear_must_change_password() returns void
language sql security definer set search_path = public as $$
  update public.profiles set must_change_password = false where id = auth.uid()
$$;

-- Ausstehende Konten (z.B. SSO aus fremder Domäne) freigeben
create or replace function public.admin_activate_user(p_user uuid, p_role_key text) returns void
language plpgsql security definer set search_path = public as $$
declare r public.roles;
begin
  if not public.has_perm('admin.users') then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  select * into r from public.roles where key = p_role_key and kind = 'staff';
  if not found then raise exception 'Unbekannte Rolle'; end if;
  update public.profiles set kind = 'staff', role_id = r.id, is_active = true where id = p_user and kind = 'pending';
end $$;

-- ---------------------------------------------------------------------
-- Dateispeicher: Zugriff auf Objekte nur, wenn der zugehörige files-Eintrag
-- für den Benutzer sichtbar ist (RLS) bzw. im Portal freigegeben ist.
-- Pfadschema: <customer_id>/<bereich>/<uuid>-<dateiname>
-- ---------------------------------------------------------------------
create or replace function public.portal_can_read_object(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_customer_user() and exists (
    select 1 from public.files f
    where f.storage_path = p_path and not f.is_internal and f.customer_id = public.my_customer_id()
      and (
        (f.ticket_id is not null and exists (select 1 from public.tickets t where t.id = f.ticket_id and public.portal_visible_ticket(t)))
        or (f.document_id is not null and exists (select 1 from public.documents d where d.id = f.document_id and d.shared_with_customer and d.archived_at is null))
      )
  )
$$;

drop policy if exists arca_files_read on storage.objects;
drop policy if exists arca_files_insert on storage.objects;
drop policy if exists arca_files_delete on storage.objects;
create policy arca_files_read on storage.objects for select to authenticated using (
  bucket_id = 'arca-files' and (
    exists (select 1 from public.files f where f.storage_path = name)
    or public.portal_can_read_object(name)
  )
);
create policy arca_files_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'arca-files' and (
    (public.is_staff() and public.can_access_customer(((storage.foldername(name))[1])::uuid))
    or (public.is_customer_user() and (storage.foldername(name))[1] = public.my_customer_id()::text and (storage.foldername(name))[2] = 'portal')
  )
);
create policy arca_files_delete on storage.objects for delete to authenticated using (
  bucket_id = 'arca-files' and public.is_staff() and exists (select 1 from public.files f where f.storage_path = name)
);

-- Kundenportal: hochgeladene Datei registrieren
create or replace function public.portal_register_file(p_number int, p_path text, p_name text, p_mime text, p_size bigint) returns uuid
language plpgsql security definer set search_path = public as $$
declare t public.tickets; fid uuid;
begin
  perform public.portal_assert();
  select * into t from public.tickets where number = p_number;
  if not found or not public.portal_visible_ticket(t) or t.status in ('abgeschlossen','storniert') then raise exception 'Ticket nicht gefunden'; end if;
  if split_part(p_path, '/', 1) <> t.customer_id::text or split_part(p_path, '/', 2) <> 'portal' then raise exception 'Ungültiger Pfad'; end if;
  insert into public.files (customer_id, storage_path, file_name, mime_type, size_bytes, ticket_id, is_internal, uploaded_by)
  values (t.customer_id, p_path, left(p_name, 255), p_mime, p_size, t.id, false, auth.uid()) returning id into fid;
  return fid;
end $$;

-- ---------------------------------------------------------------------
-- E-Mail-Eingang: gemeinsame Logik für Microsoft Graph und Simulation
-- ---------------------------------------------------------------------
-- Ablauf:
--  1. Duplikate über internet_message_id / graph_message_id verwerfen
--  2. Automatische Antworten erkennen (Auto-Submitted, Betreff, Absender) -> keine Tickets, keine Bestätigung
--  3. Zuordnung zu bestehendem Ticket: In-Reply-To/References auf bekannte Nachrichten,
--     danach Ticketnummer im Betreff – jeweils nur, wenn der Absender zum Ticketkunden gehört
--  4. Absender über Kontakt-E-Mail oder eindeutige Kundendomäne erkennen
--  5. Unbekannte Absender -> Zuordnung offen (manuell)
create or replace function public.ingest_inbound_email(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  em_id uuid;
  sender text := lower(trim(p ->> 'from_address'));
  dom text := split_part(lower(trim(p ->> 'from_address')), '@', 2);
  subj text := coalesce(p ->> 'subject', '');
  is_auto boolean := false;
  ct public.contacts;
  cust_id uuid;
  t public.tickets;
  num int;
  ref_ids text[];
  result jsonb;
  support text := (select support_email from public.app_settings limit 1);
begin
  if sender is null or sender = '' then raise exception 'Absender fehlt'; end if;
  -- 1. Duplikate
  if exists (select 1 from public.email_messages where (p ->> 'internet_message_id') is not null and internet_message_id = p ->> 'internet_message_id')
     or exists (select 1 from public.email_messages where (p ->> 'graph_message_id') is not null and graph_message_id = p ->> 'graph_message_id') then
    return jsonb_build_object('status', 'duplikat');
  end if;
  -- 2. Automatische Antworten / Schleifenschutz
  is_auto := coalesce((p ->> 'auto_submitted') not in ('', 'no'), false)
    or coalesce(p ->> 'precedence', '') in ('bulk','junk','list','auto_reply')
    or subj ~* '^(automatische antwort|auto(matic)? ?reply|abwesenheit|out of office|réponse automatique|risposta automatica|undeliverable|unzustellbar|delivery status notification)'
    or sender ~* '^(mailer-daemon|postmaster|no-?reply|noreply)@'
    or sender = lower(support)
    or (select count(*) from public.email_messages where from_address = sender and received_at > now() - interval '10 minutes') >= 5;

  insert into public.email_messages (direction, graph_message_id, internet_message_id, in_reply_to, references_header, conversation_id, from_address, from_name,
    to_addresses, cc_addresses, subject, body_text, received_at, is_auto_reply, attachments, status)
  values ('inbound', p ->> 'graph_message_id', p ->> 'internet_message_id', p ->> 'in_reply_to', p ->> 'references', p ->> 'conversation_id', sender, p ->> 'from_name',
    coalesce(array(select jsonb_array_elements_text(p -> 'to')), '{}'), coalesce(array(select jsonb_array_elements_text(p -> 'cc')), '{}'),
    left(subj, 500), left(coalesce(p ->> 'body_text', ''), 100000), coalesce((p ->> 'received_at')::timestamptz, now()), is_auto, coalesce(p -> 'attachments', '[]'), 'neu')
  returning id into em_id;

  if is_auto then
    update public.email_messages set status = 'ignoriert', status_reason = 'Automatische Antwort oder Schleifenschutz' where id = em_id;
    return jsonb_build_object('status', 'ignoriert', 'email_id', em_id);
  end if;

  -- 4. Absender erkennen
  select * into ct from public.contacts where lower(email) = sender and archived_at is null limit 1;
  if found then cust_id := ct.customer_id;
  else select customer_id into cust_id from public.customer_domains where domain = dom;
  end if;

  -- 3. Bestehendes Ticket: Nachrichtenkennungen
  ref_ids := array_remove(array[p ->> 'in_reply_to'] || string_to_array(coalesce(p ->> 'references', ''), ' '), null);
  select tk.* into t from public.email_messages m join public.tickets tk on tk.id = m.ticket_id
  where m.internet_message_id = any (ref_ids) and m.ticket_id is not null
  order by m.received_at desc limit 1;
  -- Fallback: Ticketnummer im Betreff
  if t.id is null then
    num := nullif(substring(subj from '\[?ARCA-(\d+)\]?'), '')::int;
    if num is not null then select * into t from public.tickets where number = num; end if;
  end if;
  -- Nur validierte Absender dürfen an ein Ticket anhängen
  if t.id is not null and cust_id is distinct from t.customer_id then
    t := null;
  end if;

  if t.id is not null then
    insert into public.ticket_messages (ticket_id, author_name, author_email, direction, channel, body, email_message_id)
    values (t.id, coalesce(p ->> 'from_name', sender), sender, 'inbound', 'email', left(coalesce(p ->> 'body_text', ''), 100000), em_id);
    update public.email_messages set ticket_id = t.id, customer_id = t.customer_id, status = 'verarbeitet', status_reason = 'Antwort zu bestehendem Ticket' where id = em_id;
    return jsonb_build_object('status', 'antwort', 'ticket_number', t.number, 'email_id', em_id);
  end if;

  if cust_id is null then
    update public.email_messages set status = 'zuordnung_offen', status_reason = 'Unbekannter Absender' where id = em_id;
    return jsonb_build_object('status', 'zuordnung_offen', 'email_id', em_id);
  end if;

  result := public._create_ticket_from_email(em_id, cust_id, ct.id);
  return result;
end $$;

create or replace function public._create_ticket_from_email(p_email uuid, p_customer uuid, p_contact uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  em public.email_messages; tid uuid; n int; ack text;
  s public.app_settings;
begin
  select * into em from public.email_messages where id = p_email;
  select * into s from public.app_settings limit 1;
  insert into public.tickets (subject, description, customer_id, contact_id, source, requester_email, email_thread_key)
  values (coalesce(nullif(trim(em.subject), ''), '(ohne Betreff)'), em.body_text, p_customer, p_contact, 'email', em.from_address, coalesce(em.conversation_id, em.internet_message_id))
  returning id, number into tid, n;
  insert into public.ticket_messages (ticket_id, author_name, author_email, direction, channel, body, email_message_id, created_at)
  values (tid, coalesce(em.from_name, em.from_address), em.from_address, 'inbound', 'email', em.body_text, em.id, em.received_at);
  update public.email_messages set ticket_id = tid, customer_id = p_customer, status = 'verarbeitet', status_reason = 'Neues Ticket' where id = p_email;
  -- Eingangsbestätigung (wird vom Versandprozess nur bei aktivierter Integration verschickt)
  if s.auto_ack_enabled then
    ack := replace(s.auto_ack_template, '{{ticket}}', public.ticket_ref(n));
    insert into public.email_messages (direction, from_address, to_addresses, subject, body_text, ticket_id, customer_id, in_reply_to, status)
    values ('outbound', s.support_email, array[em.from_address], '[' || public.ticket_ref(n) || '] ' || coalesce(em.subject, ''), ack, tid, p_customer, em.internet_message_id,
      case when exists (select 1 from public.integrations where key = 'microsoft_graph_mail' and enabled) then 'ausstehend' else 'deaktiviert' end);
  end if;
  return jsonb_build_object('status', 'ticket', 'ticket_number', n, 'email_id', p_email);
end $$;

-- Manuelle Zuordnung einer E-Mail mit unbekanntem Absender
create or replace function public.assign_inbound_email(p_email uuid, p_customer uuid, p_contact uuid, p_ticket uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare em public.email_messages; t public.tickets;
begin
  if not (public.is_staff() and public.has_perm('tickets.edit') and public.can_access_customer(p_customer)) then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  select * into em from public.email_messages where id = p_email and status = 'zuordnung_offen' for update;
  if not found then raise exception 'E-Mail nicht gefunden oder bereits zugeordnet'; end if;
  if p_contact is not null and not exists (select 1 from public.contacts where id = p_contact and customer_id = p_customer) then
    raise exception 'Ansprechpartner gehört nicht zum Kunden';
  end if;
  if p_ticket is not null then
    select * into t from public.tickets where id = p_ticket and customer_id = p_customer;
    if not found then raise exception 'Ticket gehört nicht zum Kunden'; end if;
    insert into public.ticket_messages (ticket_id, author_name, author_email, direction, channel, body, email_message_id)
    values (t.id, coalesce(em.from_name, em.from_address), em.from_address, 'inbound', 'email', em.body_text, em.id);
    update public.email_messages set ticket_id = t.id, customer_id = p_customer, status = 'verarbeitet', status_reason = 'Manuell zugeordnet' where id = p_email;
    return jsonb_build_object('status', 'antwort', 'ticket_number', t.number);
  end if;
  return public._create_ticket_from_email(p_email, p_customer, p_contact);
end $$;

create or replace function public.ignore_inbound_email(p_email uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_staff() and public.has_perm('tickets.edit')) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  update public.email_messages set status = 'ignoriert', status_reason = 'Manuell ignoriert' where id = p_email and status = 'zuordnung_offen';
end $$;

-- Simulation (Testumgebung): identischer Verarbeitungsweg wie Microsoft Graph
create or replace function public.simulate_inbound_email(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_staff() and public.has_perm('tickets.edit')) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  return public.ingest_inbound_email(p || jsonb_build_object('graph_message_id', null, 'simulated', true));
end $$;

-- Ausgehende Antwort aus dem Ticket als E-Mail einreihen (nur öffentliche Nachrichten!)
create or replace function public.queue_reply_email() returns trigger
language plpgsql security definer set search_path = public as $$
declare t public.tickets; s public.app_settings; to_addr text; last_in text; v_enabled boolean;
begin
  if new.direction <> 'outbound' or new.channel <> 'email' then return new; end if;
  select * into t from public.tickets where id = new.ticket_id;
  select * into s from public.app_settings limit 1;
  to_addr := coalesce((select email from public.contacts where id = t.contact_id), t.requester_email);
  if to_addr is null then
    update public.ticket_messages set email_status = 'fehler' where id = new.id;
    return new;
  end if;
  select internet_message_id into last_in from public.email_messages where ticket_id = t.id and direction = 'inbound' order by received_at desc limit 1;
  v_enabled := exists (select 1 from public.integrations i where i.key = 'microsoft_graph_mail' and i.enabled);
  insert into public.email_messages (direction, from_address, to_addresses, subject, body_text, ticket_id, customer_id, in_reply_to, status)
  values ('outbound', s.support_email, array[to_addr], '[' || public.ticket_ref(t.number) || '] ' || t.subject, new.body, t.id, t.customer_id, last_in,
    case when v_enabled then 'ausstehend' else 'deaktiviert' end);
  update public.ticket_messages set email_status = case when v_enabled then 'ausstehend' else 'deaktiviert' end where id = new.id;
  return new;
end $$;
create trigger ticket_messages_queue_email after insert on public.ticket_messages
for each row execute function public.queue_reply_email();

revoke execute on function public.ingest_inbound_email(jsonb) from public, anon, authenticated;
revoke execute on function public._create_ticket_from_email(uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.queue_reply_email() from public, anon, authenticated;
revoke execute on function public.admin_create_user(text, text, text, text, uuid, uuid) from public, anon;
grant execute on function public.admin_create_user(text, text, text, text, uuid, uuid) to authenticated;
grant execute on function public.ingest_inbound_email(jsonb) to service_role;
revoke execute on all functions in schema public from anon;
