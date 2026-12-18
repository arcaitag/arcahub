-- =====================================================================
-- ARCA Hub – Grundlagen: Erweiterungen, Rollen, Berechtigungen, Profile
-- =====================================================================
-- Sicherheitsprinzip: Jede Tabelle hat Row Level Security. Berechtigungen
-- werden ausschliesslich in der Datenbank über has_perm() geprüft.
-- Finanzdaten liegen in separaten Tabellen, die nur mit Finanzrechten
-- lesbar sind. So erreichen Beträge ohne Berechtigung niemals das Frontend.

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- Rollen und Berechtigungen
-- ---------------------------------------------------------------------
create table public.permissions (
  key text primary key,
  label text not null,
  description text,
  category text not null,
  is_financial boolean not null default false,
  sort int not null default 0
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  description text,
  kind text not null default 'staff' check (kind in ('staff','customer')),
  is_system boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_key text not null references public.permissions(key) on delete cascade,
  primary key (role_id, permission_key)
);

-- ---------------------------------------------------------------------
-- Profile (1:1 zu auth.users)
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  kind text not null default 'pending' check (kind in ('staff','customer','pending')),
  email text not null,
  full_name text not null default '',
  initials text generated always as (
    upper(left(split_part(trim(full_name), ' ', 1), 1) || left(split_part(trim(full_name), ' ', 2), 1))
  ) stored,
  job_title text,
  phone text,
  role_id uuid references public.roles(id),
  is_active boolean not null default false,
  -- Mitarbeiter: Zugriff auf ausgewählte Kunden beschränken
  restrict_customers boolean not null default false,
  weekly_hours numeric(5,2) not null default 42,
  -- Kundenbenutzer
  customer_id uuid,
  contact_id uuid,
  theme text not null default 'system' check (theme in ('light','dark','system')),
  sidebar_collapsed boolean not null default false,
  dashboard_layout jsonb,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.profiles (role_id);
create index on public.profiles (customer_id);

-- Individuelle Abweichungen pro Benutzer (erteilen oder entziehen)
create table public.user_permission_overrides (
  user_id uuid not null references public.profiles(id) on delete cascade,
  permission_key text not null references public.permissions(key) on delete cascade,
  granted boolean not null,
  primary key (user_id, permission_key)
);

-- ---------------------------------------------------------------------
-- Hilfsfunktionen (SECURITY DEFINER, damit sie in RLS-Policies ohne
-- Rekursion genutzt werden können). search_path ist fixiert.
-- ---------------------------------------------------------------------
create or replace function public.current_kind() returns text
language sql stable security definer set search_path = public as $$
  select kind from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select kind = 'staff' from public.profiles where id = auth.uid() and is_active), false)
$$;

create or replace function public.is_customer_user() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select kind = 'customer' from public.profiles where id = auth.uid() and is_active), false)
$$;

create or replace function public.my_customer_id() returns uuid
language sql stable security definer set search_path = public as $$
  select customer_id from public.profiles where id = auth.uid() and is_active and kind = 'customer'
$$;

create or replace function public.my_contact_id() returns uuid
language sql stable security definer set search_path = public as $$
  select contact_id from public.profiles where id = auth.uid() and is_active and kind = 'customer'
$$;

create or replace function public.has_perm(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select o.granted from public.user_permission_overrides o where o.user_id = auth.uid() and o.permission_key = p),
    exists (
      select 1 from public.profiles pr
      join public.role_permissions rp on rp.role_id = pr.role_id
      where pr.id = auth.uid() and pr.is_active and rp.permission_key = p
    )
  )
$$;

-- Liste aller effektiven Berechtigungen des angemeldeten Benutzers
create or replace function public.my_permissions() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(key order by key), '{}') from public.permissions p
  where public.has_perm(p.key)
$$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles
for each row execute function public.touch_updated_at();

-- Lokales Datum in der Zeitzone Europe/Zurich
create or replace function public.ch_today() returns date
language sql stable as $$ select (now() at time zone 'Europe/Zurich')::date $$;

-- Unveränderliche Hilfsfunktion für generierte Suchspalten
create or replace function public.tags_text(t text[]) returns text
language sql immutable parallel safe as $$ select coalesce(array_to_string(t, ' '), '') $$;
