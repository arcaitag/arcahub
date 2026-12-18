-- =====================================================================
-- Zeiterfassung, Stundenansätze, Verrechnung
-- =====================================================================
-- Trennung:
--   time_entries            -> für Mitarbeitende (keine Beträge)
--   time_entry_amounts      -> Ansatz/Betrag, nur mit Finanzrecht lesbar
--   service_rates           -> zentrale Ansätze (Finanz)
--   customer_rates          -> kundenspezifische Ansätze (Finanz)
-- Der Betrag wird ausschliesslich per Trigger im Backend berechnet.
-- Der zum Leistungszeitpunkt gültige Ansatz wird als Snapshot gespeichert.

create table public.service_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  is_billable_default boolean not null default true,
  sort int not null default 0,
  is_active boolean not null default true
);

create table public.service_rates (
  id uuid primary key default gen_random_uuid(),
  service_category_id uuid not null references public.service_categories(id) on delete cascade,
  rate_chf numeric(10,2) not null check (rate_chf >= 0),
  valid_from date not null,
  created_at timestamptz not null default now(),
  unique (service_category_id, valid_from)
);

create table public.customer_rates (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  service_category_id uuid not null references public.service_categories(id) on delete cascade,
  rate_chf numeric(10,2) not null check (rate_chf >= 0),
  valid_from date not null,
  created_at timestamptz not null default now(),
  unique (customer_id, service_category_id, valid_from)
);

-- Kundenspezifische Verrechnungseinstellungen (Finanz)
create table public.customer_billing (
  customer_id uuid primary key references public.customers(id) on delete cascade,
  rounding_minutes int check (rounding_minutes in (1,5,6,10,15,30)),
  rounding_mode text check (rounding_mode in ('auf','kaufmaennisch','ab')),
  minimum_minutes int,
  monthly_flat_chf numeric(10,2),
  included_hours numeric(8,2),
  travel_flat_chf numeric(10,2),
  travel_billable boolean not null default true,
  billing_email text,
  notes text,
  updated_at timestamptz not null default now()
);

-- Globale Verrechnungseinstellungen (Finanz)
create table public.billing_settings (
  id boolean primary key default true check (id),
  vat_rate numeric(5,2) not null default 8.1,
  rounding_minutes int not null default 15,
  rounding_mode text not null default 'auf',
  minimum_minutes int not null default 15,
  travel_rate_chf numeric(10,2) not null default 120,
  payment_terms_days int not null default 30,
  invoice_prefix text not null default 'LR',
  bank_iban text,
  updated_at timestamptz not null default now()
);

create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  customer_id uuid not null references public.customers(id),
  ticket_id uuid references public.tickets(id) on delete set null,
  project_id uuid,
  project_task_id uuid,
  entry_date date not null default public.ch_today(),
  start_time time,
  end_time time,
  duration_minutes int not null check (duration_minutes > 0 and duration_minutes <= 1440),
  activity text not null check (length(activity) between 1 and 2000),
  service_category_id uuid references public.service_categories(id),
  work_location text not null default 'remote' check (work_location in ('remote','vor_ort','intern')),
  billable boolean not null default true,
  travel_minutes int not null default 0 check (travel_minutes >= 0),
  expenses_chf numeric(10,2) not null default 0 check (expenses_chf >= 0),
  expenses_note text,
  internal_note text,
  billing_status text not null default 'offen' check (billing_status in ('offen','freigegeben','verrechnet','nicht_verrechenbar')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.time_entries (user_id, entry_date);
create index on public.time_entries (customer_id, entry_date);
create index on public.time_entries (ticket_id);
create index on public.time_entries (project_id);
create index on public.time_entries (billing_status);

create table public.time_entry_amounts (
  time_entry_id uuid primary key references public.time_entries(id) on delete cascade,
  rate_chf numeric(10,2) not null,
  rate_source text not null check (rate_source in ('kunde','standard','keiner')),
  amount_chf numeric(12,2) not null,
  travel_amount_chf numeric(12,2) not null default 0,
  computed_at timestamptz not null default now()
);

-- Laufende Stoppuhr pro Benutzer (Server-seitig, übersteht Neuladen und Gerätewechsel)
create table public.running_timers (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  started_at timestamptz not null default now(),
  paused_at timestamptz,
  paused_seconds int not null default 0,
  customer_id uuid references public.customers(id) on delete cascade,
  ticket_id uuid references public.tickets(id) on delete set null,
  project_id uuid,
  activity text,
  service_category_id uuid references public.service_categories(id)
);

-- Ansatz zu einem Stichtag ermitteln (nur intern verwendet)
create or replace function public.resolve_rate(p_customer uuid, p_category uuid, p_date date, out rate numeric, out source text)
language plpgsql stable security definer set search_path = public as $$
begin
  select r.rate_chf into rate from public.customer_rates r
  where r.customer_id = p_customer and r.service_category_id = p_category and r.valid_from <= p_date
  order by r.valid_from desc limit 1;
  if found then source := 'kunde'; return; end if;
  select r.rate_chf into rate from public.service_rates r
  where r.service_category_id = p_category and r.valid_from <= p_date
  order by r.valid_from desc limit 1;
  if found then source := 'standard'; return; end if;
  rate := 0; source := 'keiner';
end $$;
revoke execute on function public.resolve_rate(uuid, uuid, date) from public, anon, authenticated;

create or replace function public.compute_time_entry_amount() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r numeric; s text;
  existing public.time_entry_amounts;
  travel_rate numeric;
begin
  select * into existing from public.time_entry_amounts where time_entry_id = new.id;
  -- Snapshot des Ansatzes nur neu bestimmen, wenn Kunde, Kategorie oder Datum ändern
  if existing.time_entry_id is null
     or tg_op = 'INSERT'
     or new.customer_id is distinct from old.customer_id
     or new.service_category_id is distinct from old.service_category_id
     or new.entry_date is distinct from old.entry_date then
    select rate, source into r, s from public.resolve_rate(new.customer_id, new.service_category_id, new.entry_date);
  else
    r := existing.rate_chf; s := existing.rate_source;
  end if;
  select travel_rate_chf into travel_rate from public.billing_settings limit 1;
  insert into public.time_entry_amounts (time_entry_id, rate_chf, rate_source, amount_chf, travel_amount_chf, computed_at)
  values (
    new.id, r, s,
    case when new.billable then round(r * new.duration_minutes / 60.0, 2) else 0 end,
    case when new.billable then round(coalesce(travel_rate, 0) * new.travel_minutes / 60.0, 2) else 0 end,
    now()
  )
  on conflict (time_entry_id) do update set
    rate_chf = excluded.rate_chf, rate_source = excluded.rate_source,
    amount_chf = excluded.amount_chf, travel_amount_chf = excluded.travel_amount_chf, computed_at = now();
  return new;
end $$;
create trigger time_entries_amount after insert or update of customer_id, service_category_id, entry_date, duration_minutes, billable, travel_minutes
on public.time_entries for each row execute function public.compute_time_entry_amount();

-- Konsistenz und Schutz verrechneter Einträge
create or replace function public.time_entries_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  t_customer uuid;
begin
  if tg_op = 'UPDATE' then
    new.updated_at := now();
    if old.billing_status = 'verrechnet' and current_setting('arca.billing_bypass', true) is distinct from 'on' then
      raise exception 'Verrechnete Zeiteinträge können nicht mehr geändert werden. Bitte eine Korrektur erfassen.';
    end if;
    -- Abrechnungsstatus darf nur durch die Verrechnung geändert werden
    if new.billing_status is distinct from old.billing_status
       and current_setting('arca.billing_bypass', true) is distinct from 'on'
       and not public.has_perm('finance.billing') then
      raise exception 'Keine Berechtigung, den Verrechnungsstatus zu ändern';
    end if;
  end if;
  if tg_op = 'INSERT' and new.billing_status <> 'offen' and not public.has_perm('finance.billing') then
    new.billing_status := 'offen';
  end if;
  if new.ticket_id is not null then
    select customer_id into t_customer from public.tickets where id = new.ticket_id;
    if t_customer is distinct from new.customer_id then
      raise exception 'Ticket gehört nicht zum gewählten Kunden';
    end if;
  end if;
  if new.start_time is not null and new.end_time is not null and new.end_time > new.start_time then
    new.duration_minutes := (extract(epoch from (new.end_time - new.start_time)) / 60)::int;
  end if;
  if not new.billable and new.billing_status = 'offen' then new.billing_status := 'nicht_verrechenbar'; end if;
  if new.billable and new.billing_status = 'nicht_verrechenbar' then new.billing_status := 'offen'; end if;
  return new;
end $$;
create trigger time_entries_guard before insert or update on public.time_entries
for each row execute function public.time_entries_guard();

create or replace function public.time_entries_delete_guard() returns trigger
language plpgsql as $$
begin
  if old.billing_status = 'verrechnet' then
    raise exception 'Verrechnete Zeiteinträge können nicht gelöscht werden';
  end if;
  return old;
end $$;
create trigger time_entries_delete_guard before delete on public.time_entries
for each row execute function public.time_entries_delete_guard();

-- ---------------------------------------------------------------------
-- Leistungsrapporte / Verrechnung
-- ---------------------------------------------------------------------
create sequence public.invoice_number_seq start 2026001;

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  customer_id uuid not null references public.customers(id),
  period_start date not null,
  period_end date not null,
  status text not null default 'entwurf' check (status in ('entwurf','freigegeben','verrechnet','storniert')),
  group_by text not null default 'ticket' check (group_by in ('ticket','projekt','kategorie','keine')),
  vat_rate numeric(5,2) not null,
  rounding_minutes int not null,
  rounding_mode text not null,
  subtotal_chf numeric(12,2) not null default 0,
  flat_fee_chf numeric(12,2) not null default 0,
  expenses_chf numeric(12,2) not null default 0,
  travel_chf numeric(12,2) not null default 0,
  vat_chf numeric(12,2) not null default 0,
  total_chf numeric(12,2) not null default 0,
  total_minutes int not null default 0,
  notes text,
  released_to_customer boolean not null default false,
  released_with_amounts boolean not null default false,
  created_by uuid references public.profiles(id),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  booked_at timestamptz,
  export_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.invoices (customer_id);

create table public.invoice_lines (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  time_entry_id uuid references public.time_entries(id),
  line_type text not null default 'zeit' check (line_type in ('zeit','pauschale','spesen','reise','korrektur')),
  entry_date date,
  description text not null,
  group_label text,
  employee_name text,
  minutes int not null default 0,
  billed_minutes int not null default 0,
  rate_chf numeric(10,2) not null default 0,
  amount_chf numeric(12,2) not null default 0,
  sort int not null default 0
);
create index on public.invoice_lines (invoice_id);
-- Schutz vor doppelter Verrechnung: ein Zeiteintrag nur in einem aktiven Rapport
create unique index invoice_lines_once on public.invoice_lines (time_entry_id) where time_entry_id is not null and line_type = 'zeit';

create table public.invoice_corrections (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  reason text not null,
  amount_chf numeric(12,2) not null,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- Rundung von Minuten gemäss Regel
create or replace function public.round_minutes(m int, step int, mode text, minimum int) returns int
language sql immutable as $$
  select greatest(
    coalesce(minimum, 0),
    case
      when step is null or step <= 1 then m
      when mode = 'ab' then (floor(m::numeric / step) * step)::int
      when mode = 'kaufmaennisch' then (round(m::numeric / step) * step)::int
      else (ceil(m::numeric / step) * step)::int
    end
  )
$$;
