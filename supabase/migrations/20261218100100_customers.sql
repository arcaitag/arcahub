-- =====================================================================
-- Kunden, Standorte, Ansprechpartner, SLA
-- =====================================================================

create table public.sla_policies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  -- Reaktions- und Lösungszeiten in Minuten je Priorität
  response_minutes jsonb not null default '{"tief":480,"normal":240,"hoch":60,"kritisch":30}',
  resolution_minutes jsonb not null default '{"tief":4800,"normal":2400,"hoch":480,"kritisch":240}',
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create sequence public.customer_number_seq start 10001;

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('K-' || nextval('public.customer_number_seq')::text),
  name text not null,
  short_name text,
  is_internal boolean not null default false,
  status text not null default 'aktiv' check (status in ('aktiv','interessent','inaktiv')),
  street text,
  postal_code text,
  city text,
  country text not null default 'CH',
  phone text,
  email text,
  website text,
  domains text[] not null default '{}',
  logo_path text,
  opening_hours text,
  support_hours text,
  industry text,
  account_manager_id uuid references public.profiles(id),
  deputy_id uuid references public.profiles(id),
  sla_policy_id uuid references public.sla_policies(id),
  support_agreement text,
  internal_notes text,
  password_manager_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index customers_single_internal on public.customers (is_internal) where is_internal;
create index customers_name_trgm on public.customers using gin (name extensions.gin_trgm_ops);
create index customers_domains on public.customers using gin (domains);
create trigger customers_touch before update on public.customers
for each row execute function public.touch_updated_at();

-- Eine Kundendomäne darf genau einem Kunden gehören (eindeutige E-Mail-Zuordnung)
create table public.customer_domains (
  domain text primary key check (domain = lower(domain)),
  customer_id uuid not null references public.customers(id) on delete cascade
);

create or replace function public.sync_customer_domains() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.customer_domains where customer_id = new.id;
  insert into public.customer_domains (domain, customer_id)
  select distinct lower(trim(d)), new.id from unnest(new.domains) d where trim(d) <> '';
  return new;
end $$;
create trigger customers_domains_sync after insert or update of domains on public.customers
for each row execute function public.sync_customer_domains();

alter table public.profiles
  add constraint profiles_customer_fk foreign key (customer_id) references public.customers(id) on delete cascade;

-- Zugriffsbeschränkung von Mitarbeitern auf einzelne Kunden
create table public.user_customer_access (
  user_id uuid not null references public.profiles(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  primary key (user_id, customer_id)
);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  name text not null,
  street text,
  postal_code text,
  city text,
  phone text,
  notes text,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.locations (customer_id);
create trigger locations_touch before update on public.locations
for each row execute function public.touch_updated_at();

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  location_id uuid references public.locations(id) on delete set null,
  first_name text not null,
  last_name text not null,
  full_name text generated always as (trim(first_name || ' ' || last_name)) stored,
  email text,
  phone text,
  mobile text,
  job_title text,
  is_primary boolean not null default false,
  is_escalation boolean not null default false,
  is_vip boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create index on public.contacts (customer_id);
create unique index contacts_email_unique on public.contacts (lower(email)) where email is not null and archived_at is null;
create index contacts_name_trgm on public.contacts using gin (full_name extensions.gin_trgm_ops);
create trigger contacts_touch before update on public.contacts
for each row execute function public.touch_updated_at();

alter table public.profiles
  add constraint profiles_contact_fk foreign key (contact_id) references public.contacts(id) on delete set null;

-- Zugriffsprüfung auf einen Kunden
create or replace function public.can_access_customer(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when cid is null then false
    when exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_active and p.kind = 'staff') then
      (select not p.restrict_customers from public.profiles p where p.id = auth.uid())
      or exists (select 1 from public.user_customer_access a where a.user_id = auth.uid() and a.customer_id = cid)
      or exists (select 1 from public.customers c where c.id = cid and c.is_internal)
    when exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_active and p.kind = 'customer') then
      cid = public.my_customer_id()
    else false
  end
$$;

create or replace function public.internal_customer_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.customers where is_internal limit 1
$$;

-- Dateien pro Kunde (privater Speicher, Zugriff nur über den Server)
create table public.files (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null,
  -- Bezug (optional)
  ticket_id uuid,
  document_id uuid,
  asset_id uuid,
  contract_id uuid,
  is_internal boolean not null default true,
  uploaded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index on public.files (customer_id);
create index on public.files (ticket_id);
create index on public.files (asset_id);
create index on public.files (document_id);
