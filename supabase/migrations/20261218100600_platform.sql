-- =====================================================================
-- Benachrichtigungen, E-Mail, Integrationen, Einstellungen, Audit-Log
-- =====================================================================

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'info',
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, read_at, created_at desc);

-- Interne Funktion; Benachrichtigungen enthalten nie Finanzbeträge
create or replace function public.notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_user is null or p_user = auth.uid() then return; end if;
  insert into public.notifications (user_id, kind, title, body, link) values (p_user, p_kind, p_title, p_body, p_link);
end $$;
revoke execute on function public.notify(uuid, text, text, text, text) from public, anon, authenticated;

-- Erwähnung von Mitarbeitenden in internen Notizen
create or replace function public.ticket_notes_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  u uuid; t public.tickets;
begin
  select * into t from public.tickets where id = new.ticket_id;
  foreach u in array new.mentions loop
    if exists (select 1 from public.profiles where id = u and kind = 'staff' and is_active) then
      perform public.notify(u, 'erwaehnung', 'Erwähnung in ' || public.ticket_ref(t.number), left(t.subject, 140), '/tickets/' || t.number);
    end if;
  end loop;
  return new;
end $$;
create trigger ticket_notes_notify after insert on public.ticket_notes
for each row execute function public.ticket_notes_notify();

create or replace function public.tickets_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.assignee_id is not null and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id) then
    perform public.notify(new.assignee_id, 'zuweisung', 'Ticket zugewiesen: ' || public.ticket_ref(new.number), left(new.subject, 140), '/tickets/' || new.number);
  end if;
  return new;
end $$;
create trigger tickets_notify after insert or update of assignee_id on public.tickets
for each row execute function public.tickets_notify();

create or replace function public.ticket_messages_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare t public.tickets;
begin
  if new.direction = 'inbound' then
    select * into t from public.tickets where id = new.ticket_id;
    perform public.notify(t.assignee_id, 'antwort', 'Neue Kundenantwort: ' || public.ticket_ref(t.number), left(t.subject, 140), '/tickets/' || t.number);
  end if;
  return new;
end $$;
create trigger ticket_messages_notify after insert on public.ticket_messages
for each row execute function public.ticket_messages_notify();

-- ---------------------------------------------------------------------
-- E-Mail (Microsoft Graph) – Ablage und Deduplizierung
-- ---------------------------------------------------------------------
create table public.email_messages (
  id uuid primary key default gen_random_uuid(),
  direction text not null check (direction in ('inbound','outbound')),
  graph_message_id text unique,
  internet_message_id text unique,
  in_reply_to text,
  references_header text,
  conversation_id text,
  from_address text not null,
  from_name text,
  to_addresses text[] not null default '{}',
  cc_addresses text[] not null default '{}',
  subject text not null default '',
  body_text text not null default '',
  received_at timestamptz not null default now(),
  is_auto_reply boolean not null default false,
  ticket_id uuid references public.tickets(id) on delete set null,
  customer_id uuid references public.customers(id) on delete set null,
  status text not null default 'neu' check (status in ('neu','verarbeitet','zuordnung_offen','ignoriert','fehler','gesendet','ausstehend','deaktiviert')),
  status_reason text,
  attachments jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index on public.email_messages (status);
create index on public.email_messages (conversation_id);
create index on public.email_messages (ticket_id);

-- ---------------------------------------------------------------------
-- Integrationen (ohne Geheimnisse; diese liegen in der Server-Secret-Verwaltung)
-- ---------------------------------------------------------------------
create table public.integrations (
  key text primary key,
  name text not null,
  category text not null,
  description text,
  enabled boolean not null default false,
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  config jsonb not null default '{}',
  last_sync_at timestamptz,
  last_status text,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Allgemeine Einstellungen (nicht finanziell)
-- ---------------------------------------------------------------------
create table public.app_settings (
  id boolean primary key default true check (id),
  company_name text not null default 'Arca-IT AG',
  company_street text default 'Wölflistrasse 5',
  company_postal_code text default '3006',
  company_city text default 'Bern',
  company_phone text default '031 829 80 80',
  company_email text default 'info@arca-it.ch',
  support_email text not null default 'support@arca-it.ch',
  sso_domains text[] not null default '{arca-it.ch}',
  doc_review_default_days int not null default 365,
  contract_reminder_days int not null default 60,
  auto_ack_enabled boolean not null default true,
  auto_ack_template text not null default 'Guten Tag

Vielen Dank für Ihre Nachricht. Wir haben Ihre Anfrage unter der Ticketnummer {{ticket}} erfasst und melden uns so rasch wie möglich.

Bitte belassen Sie die Ticketnummer im Betreff, wenn Sie auf diese E-Mail antworten.

Freundliche Grüsse
Ihr Arca-IT Support',
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Audit-Log
-- ---------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  table_name text not null,
  record_id text,
  action text not null,
  actor_id uuid,
  changed jsonb,
  is_financial boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.audit_log (table_name, record_id);
create index on public.audit_log (created_at desc);

create or replace function public.audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  diff jsonb;
  rec_id text;
  fin boolean := coalesce(tg_argv[0], 'false')::boolean;
begin
  if tg_op = 'INSERT' then
    diff := to_jsonb(new); rec_id := coalesce(to_jsonb(new) ->> 'id', to_jsonb(new) ->> 'customer_id', to_jsonb(new) ->> 'time_entry_id');
  elsif tg_op = 'DELETE' then
    diff := to_jsonb(old); rec_id := coalesce(to_jsonb(old) ->> 'id', to_jsonb(old) ->> 'customer_id', to_jsonb(old) ->> 'time_entry_id');
  else
    rec_id := coalesce(to_jsonb(new) ->> 'id', to_jsonb(new) ->> 'customer_id', to_jsonb(new) ->> 'time_entry_id');
    select jsonb_object_agg(n.key, jsonb_build_object('alt', o.value, 'neu', n.value)) into diff
    from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o on o.key = n.key
    where n.value is distinct from o.value and n.key not in ('updated_at','search','content','content_text');
    if diff is null then return new; end if;
  end if;
  -- Grosse Inhalte nicht ins Log schreiben
  diff := diff - 'search' - 'content';
  insert into public.audit_log (table_name, record_id, action, actor_id, changed, is_financial)
  values (tg_table_name, rec_id, lower(tg_op), auth.uid(), diff, fin);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['customers','locations','contacts','tickets','time_entries','documents','doc_folders','assets',
    'projects','project_tasks','maintenance_plans','contracts','licenses','profiles','roles','role_permissions',
    'user_permission_overrides','user_customer_access','integrations','app_settings','files'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_trigger(''false'')', t || '_audit', t);
  end loop;
  foreach t in array array['service_rates','customer_rates','customer_billing','billing_settings','invoices','invoice_corrections',
    'contract_financials','license_financials','project_financials'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_trigger(''true'')', t || '_audit', t);
  end loop;
end $$;
