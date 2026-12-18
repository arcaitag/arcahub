-- =====================================================================
-- Ticketsystem
-- =====================================================================

create type public.ticket_status as enum (
  'neu','zugewiesen','in_bearbeitung','warten_kunde','warten_drittanbieter','geplant','geloest','abgeschlossen','storniert'
);
create type public.ticket_priority as enum ('tief','normal','hoch','kritisch');
create type public.ticket_source as enum ('intern','portal','email','wartung','monitoring','telefon');

create table public.ticket_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  color text,
  sort int not null default 0,
  is_active boolean not null default true
);

create sequence public.ticket_number_seq start 1001;

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  number int not null unique default nextval('public.ticket_number_seq'),
  subject text not null check (length(subject) between 1 and 300),
  description text,
  customer_id uuid not null references public.customers(id),
  contact_id uuid references public.contacts(id) on delete set null,
  location_id uuid references public.locations(id) on delete set null,
  assignee_id uuid references public.profiles(id) on delete set null,
  category_id uuid references public.ticket_categories(id) on delete set null,
  priority public.ticket_priority not null default 'normal',
  status public.ticket_status not null default 'neu',
  source public.ticket_source not null default 'intern',
  project_id uuid,
  parent_id uuid references public.tickets(id) on delete set null,
  merged_into_id uuid references public.tickets(id) on delete set null,
  maintenance_run_id uuid,
  sla_policy_id uuid references public.sla_policies(id),
  response_due_at timestamptz,
  due_at timestamptz,
  first_response_at timestamptz,
  resolved_at timestamptz,
  closed_at timestamptz,
  follow_up_at timestamptz,
  follow_up_note text,
  scheduled_at timestamptz,
  rating smallint check (rating between 1 and 5),
  rating_comment text,
  -- E-Mail-Konversation
  email_thread_key text,
  requester_email text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  search tsvector generated always as (
    setweight(to_tsvector('german', coalesce(subject,'')), 'A') ||
    setweight(to_tsvector('german', coalesce(description,'')), 'C')
  ) stored
);
create index on public.tickets (customer_id);
create index on public.tickets (assignee_id);
create index on public.tickets (status);
create index on public.tickets (project_id);
create index tickets_search on public.tickets using gin (search);
create index tickets_subject_trgm on public.tickets using gin (subject extensions.gin_trgm_ops);

-- Beteiligte Mitarbeiter
create table public.ticket_participants (
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (ticket_id, user_id)
);

-- Öffentliche Kommunikation (für Kunden sichtbar, wird per E-Mail versendet)
create table public.ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  author_name text,
  author_email text,
  direction text not null check (direction in ('inbound','outbound')),
  channel text not null default 'portal' check (channel in ('portal','email','intern')),
  body text not null,
  email_message_id uuid,
  email_status text check (email_status in ('ausstehend','gesendet','fehler','deaktiviert')),
  created_at timestamptz not null default now()
);
create index on public.ticket_messages (ticket_id, created_at);

-- Interne Notizen: getrennte Tabelle ohne jegliche Kunden-Policy.
-- Der E-Mail-Versand liest ausschliesslich ticket_messages.
create table public.ticket_notes (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  body text not null,
  mentions uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.ticket_notes (ticket_id, created_at);

create table public.ticket_checklist_items (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  label text not null,
  is_done boolean not null default false,
  done_by uuid references public.profiles(id) on delete set null,
  done_at timestamptz,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.ticket_checklist_items (ticket_id);

-- Änderungsverlauf
create table public.ticket_events (
  id bigint generated always as identity primary key,
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  event text not null,
  field text,
  old_value text,
  new_value text,
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.ticket_events (ticket_id, created_at);

create table public.reply_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  body text not null,
  is_internal boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.saved_filters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  module text not null default 'tickets',
  name text not null,
  filter jsonb not null,
  created_at timestamptz not null default now()
);

-- Ticketnummer im Format ARCA-1048
create or replace function public.ticket_ref(n int) returns text
language sql immutable as $$ select 'ARCA-' || n::text $$;

-- Vor dem Einfügen: SLA-Fristen berechnen, Ersteller setzen
create or replace function public.tickets_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  pol public.sla_policies;
begin
  if new.created_by is null then new.created_by := auth.uid(); end if;
  if new.sla_policy_id is null then
    select sla_policy_id into new.sla_policy_id from public.customers where id = new.customer_id;
  end if;
  if new.sla_policy_id is null then
    select id into new.sla_policy_id from public.sla_policies where is_default limit 1;
  end if;
  select * into pol from public.sla_policies where id = new.sla_policy_id;
  if found then
    new.response_due_at := coalesce(new.response_due_at, now() + make_interval(mins => (pol.response_minutes ->> new.priority::text)::int));
    new.due_at := coalesce(new.due_at, now() + make_interval(mins => (pol.resolution_minutes ->> new.priority::text)::int));
  end if;
  if new.assignee_id is not null and new.status = 'neu' then new.status := 'zugewiesen'; end if;
  -- Kontakt, Standort und Projekt müssen zum Kunden gehören
  if new.contact_id is not null and not exists (select 1 from public.contacts c where c.id = new.contact_id and c.customer_id = new.customer_id) then
    raise exception 'Ansprechpartner gehört nicht zum Kunden';
  end if;
  if new.location_id is not null and not exists (select 1 from public.locations l where l.id = new.location_id and l.customer_id = new.customer_id) then
    raise exception 'Standort gehört nicht zum Kunden';
  end if;
  return new;
end $$;
create trigger tickets_bi before insert on public.tickets
for each row execute function public.tickets_before_insert();

create or replace function public.tickets_before_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if new.number <> old.number then raise exception 'Ticketnummer ist unveränderlich'; end if;
  if new.status in ('geloest') and old.status <> 'geloest' then new.resolved_at := now(); end if;
  if new.status in ('abgeschlossen','storniert') and old.status not in ('abgeschlossen','storniert') then new.closed_at := now(); end if;
  if new.status not in ('geloest','abgeschlossen','storniert') then new.resolved_at := null; new.closed_at := null; end if;
  if new.assignee_id is not null and old.assignee_id is null and new.status = 'neu' then new.status := 'zugewiesen'; end if;
  if new.first_response_at is null and old.status = 'neu' and new.status not in ('neu') then new.first_response_at := now(); end if;
  if new.contact_id is distinct from old.contact_id and new.contact_id is not null
     and not exists (select 1 from public.contacts c where c.id = new.contact_id and c.customer_id = new.customer_id) then
    raise exception 'Ansprechpartner gehört nicht zum Kunden';
  end if;
  return new;
end $$;
create trigger tickets_bu before update on public.tickets
for each row execute function public.tickets_before_update();

-- Verlauf automatisch protokollieren
create or replace function public.tickets_log_changes() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  actor uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    insert into public.ticket_events (ticket_id, actor_id, event, new_value, is_public)
    values (new.id, actor, 'erstellt', new.source::text, true);
    return new;
  end if;
  if new.status is distinct from old.status then
    insert into public.ticket_events (ticket_id, actor_id, event, field, old_value, new_value, is_public)
    values (new.id, actor, 'geaendert', 'status', old.status::text, new.status::text, true);
  end if;
  if new.priority is distinct from old.priority then
    insert into public.ticket_events (ticket_id, actor_id, event, field, old_value, new_value)
    values (new.id, actor, 'geaendert', 'priority', old.priority::text, new.priority::text);
  end if;
  if new.assignee_id is distinct from old.assignee_id then
    insert into public.ticket_events (ticket_id, actor_id, event, field, old_value, new_value)
    values (new.id, actor, 'geaendert', 'assignee',
      (select full_name from public.profiles where id = old.assignee_id),
      (select full_name from public.profiles where id = new.assignee_id));
  end if;
  if new.customer_id is distinct from old.customer_id then
    insert into public.ticket_events (ticket_id, actor_id, event, field, old_value, new_value)
    values (new.id, actor, 'geaendert', 'customer',
      (select name from public.customers where id = old.customer_id),
      (select name from public.customers where id = new.customer_id));
  end if;
  if new.subject is distinct from old.subject then
    insert into public.ticket_events (ticket_id, actor_id, event, field, old_value, new_value)
    values (new.id, actor, 'geaendert', 'subject', old.subject, new.subject);
  end if;
  if new.category_id is distinct from old.category_id then
    insert into public.ticket_events (ticket_id, actor_id, event, field, old_value, new_value)
    values (new.id, actor, 'geaendert', 'category',
      (select name from public.ticket_categories where id = old.category_id),
      (select name from public.ticket_categories where id = new.category_id));
  end if;
  if new.due_at is distinct from old.due_at then
    insert into public.ticket_events (ticket_id, actor_id, event, field, old_value, new_value)
    values (new.id, actor, 'geaendert', 'due_at', old.due_at::text, new.due_at::text);
  end if;
  if new.merged_into_id is distinct from old.merged_into_id and new.merged_into_id is not null then
    insert into public.ticket_events (ticket_id, actor_id, event, field, new_value, is_public)
    values (new.id, actor, 'zusammengefuehrt', 'merged_into',
      (select public.ticket_ref(number) from public.tickets where id = new.merged_into_id), true);
  end if;
  if new.archived_at is distinct from old.archived_at then
    insert into public.ticket_events (ticket_id, actor_id, event)
    values (new.id, actor, case when new.archived_at is null then 'wiederhergestellt' else 'archiviert' end);
  end if;
  return new;
end $$;
create trigger tickets_log after insert or update on public.tickets
for each row execute function public.tickets_log_changes();

-- Erste öffentliche Antwort eines Mitarbeiters setzt die Reaktionszeit
create or replace function public.ticket_messages_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.direction = 'outbound' then
    update public.tickets set first_response_at = coalesce(first_response_at, now()) where id = new.ticket_id;
  else
    -- Kundenantwort: Ticket aus "Warten auf Kunde" bzw. "Gelöst" zurückholen
    update public.tickets set status = 'in_bearbeitung'
    where id = new.ticket_id and status in ('warten_kunde','geloest');
  end if;
  update public.tickets set updated_at = now() where id = new.ticket_id;
  return new;
end $$;
create trigger ticket_messages_ai after insert on public.ticket_messages
for each row execute function public.ticket_messages_after_insert();

create or replace function public.ticket_checklist_touch() returns trigger
language plpgsql as $$
begin
  if new.is_done and not coalesce(old.is_done, false) then
    new.done_at := now(); new.done_by := auth.uid();
  elsif not new.is_done then
    new.done_at := null; new.done_by := null;
  end if;
  return new;
end $$;
create trigger ticket_checklist_bu before insert or update on public.ticket_checklist_items
for each row execute function public.ticket_checklist_touch();
