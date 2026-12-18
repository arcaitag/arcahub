-- =====================================================================
-- Inventar, Wartungen, Verträge, Lizenzen, Projekte, Kalender
-- =====================================================================

create type public.asset_category as enum (
  'computer','notebook','server','vm','firewall','switch','access_point','drucker','monitor',
  'smartphone','tablet','nas','usv','telefonanlage','software','sonstiges'
);

create sequence public.asset_number_seq start 1;

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  inventory_number text not null unique default ('INV-' || lpad(nextval('public.asset_number_seq')::text, 5, '0')),
  name text not null,
  category public.asset_category not null,
  customer_id uuid not null references public.customers(id),
  location_id uuid references public.locations(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  user_name text,
  manufacturer text,
  model text,
  serial_number text,
  operating_system text,
  cpu text,
  ram_gb numeric(8,1),
  storage_gb numeric(10,1),
  ip_address inet,
  mac_address macaddr,
  vlan text,
  purchase_date date,
  warranty_until date,
  supplier text,
  status text not null default 'in_betrieb' check (status in ('bestellt','lager','in_betrieb','reparatur','ausser_betrieb','entsorgt')),
  lifecycle text not null default 'aktiv' check (lifecycle in ('neu','aktiv','ersatz_geplant','end_of_life')),
  parent_asset_id uuid references public.assets(id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create index on public.assets (customer_id);
create index on public.assets (category);
create index assets_name_trgm on public.assets using gin (name extensions.gin_trgm_ops);
create index assets_serial_trgm on public.assets using gin (serial_number extensions.gin_trgm_ops);
create index on public.assets (ip_address);
create trigger assets_touch before update on public.assets
for each row execute function public.touch_updated_at();

create table public.ticket_assets (
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  asset_id uuid not null references public.assets(id) on delete cascade,
  primary key (ticket_id, asset_id)
);

-- ---------------------------------------------------------------------
-- Projekte
-- ---------------------------------------------------------------------
create sequence public.project_number_seq start 101;

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('P-' || nextval('public.project_number_seq')::text),
  name text not null,
  customer_id uuid not null references public.customers(id),
  lead_id uuid references public.profiles(id) on delete set null,
  description text,
  status text not null default 'geplant' check (status in ('geplant','aktiv','pausiert','abgeschlossen','abgebrochen')),
  start_date date,
  end_date date,
  budget_hours numeric(10,2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create index on public.projects (customer_id);
create trigger projects_touch before update on public.projects
for each row execute function public.touch_updated_at();

create table public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (project_id, user_id)
);

-- Finanzielles Projektbudget (Finanz)
create table public.project_financials (
  project_id uuid primary key references public.projects(id) on delete cascade,
  budget_chf numeric(12,2),
  fixed_price boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.project_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  parent_id uuid references public.project_tasks(id) on delete cascade,
  title text not null,
  description text,
  status text not null default 'offen' check (status in ('offen','in_arbeit','review','erledigt')),
  is_milestone boolean not null default false,
  assignee_id uuid references public.profiles(id) on delete set null,
  due_date date,
  estimate_hours numeric(8,2),
  sort int not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.project_tasks (project_id);

create or replace function public.project_tasks_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  if new.status = 'erledigt' and (tg_op = 'INSERT' or old.status <> 'erledigt') then new.completed_at := now(); end if;
  if new.status <> 'erledigt' then new.completed_at := null; end if;
  return new;
end $$;
create trigger project_tasks_touch before insert or update on public.project_tasks
for each row execute function public.project_tasks_touch();

alter table public.tickets add constraint tickets_project_fk foreign key (project_id) references public.projects(id) on delete set null;
alter table public.time_entries add constraint time_entries_project_fk foreign key (project_id) references public.projects(id) on delete set null;
alter table public.time_entries add constraint time_entries_task_fk foreign key (project_task_id) references public.project_tasks(id) on delete set null;
alter table public.running_timers add constraint running_timers_project_fk foreign key (project_id) references public.projects(id) on delete set null;

-- ---------------------------------------------------------------------
-- Wartungen (wiederkehrende Aufgaben)
-- ---------------------------------------------------------------------
create table public.maintenance_plans (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  title text not null,
  description text,
  interval_unit text not null check (interval_unit in ('taeglich','woechentlich','monatlich','quartalsweise','halbjaehrlich','jaehrlich')),
  interval_count int not null default 1 check (interval_count between 1 and 52),
  next_due date not null,
  lead_days int not null default 0 check (lead_days between 0 and 60),
  assignee_id uuid references public.profiles(id) on delete set null,
  category_id uuid references public.ticket_categories(id) on delete set null,
  priority public.ticket_priority not null default 'normal',
  checklist jsonb not null default '[]',
  asset_ids uuid[] not null default '{}',
  document_id uuid references public.documents(id) on delete set null,
  skip_weekends boolean not null default true,
  is_active boolean not null default true,
  last_generated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.maintenance_plans (customer_id);
create index on public.maintenance_plans (next_due) where is_active;
create trigger maintenance_plans_touch before update on public.maintenance_plans
for each row execute function public.touch_updated_at();

create table public.maintenance_runs (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.maintenance_plans(id) on delete cascade,
  due_date date not null,
  ticket_id uuid references public.tickets(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (plan_id, due_date)
);

alter table public.tickets add constraint tickets_maintenance_fk foreign key (maintenance_run_id) references public.maintenance_runs(id) on delete set null;

create or replace function public.next_interval_date(d date, unit text, cnt int) returns date
language sql immutable as $$
  select case unit
    when 'taeglich' then d + cnt
    when 'woechentlich' then d + 7 * cnt
    when 'monatlich' then (d + make_interval(months => cnt))::date
    when 'quartalsweise' then (d + make_interval(months => 3 * cnt))::date
    when 'halbjaehrlich' then (d + make_interval(months => 6 * cnt))::date
    else (d + make_interval(years => cnt))::date
  end
$$;

-- ---------------------------------------------------------------------
-- Verträge und Lizenzen
-- ---------------------------------------------------------------------
create table public.contracts (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  type text not null check (type in ('support','wartung','microsoft365','software','internet','telefonie','hosting','garantie','leasing','sonstiges')),
  title text not null,
  provider text,
  reference text,
  start_date date,
  end_date date,
  notice_period_days int,
  notice_deadline date generated always as (case when end_date is not null and notice_period_days is not null then end_date - notice_period_days end) stored,
  auto_renew boolean not null default false,
  renewal_months int,
  included_hours_per_month numeric(8,2),
  responsible_id uuid references public.profiles(id) on delete set null,
  status text not null default 'aktiv' check (status in ('entwurf','aktiv','gekuendigt','abgelaufen')),
  reminder_days int not null default 60,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.contracts (customer_id);
create index on public.contracts (end_date);
create trigger contracts_touch before update on public.contracts
for each row execute function public.touch_updated_at();

-- Vertragsbeträge (Finanz)
create table public.contract_financials (
  contract_id uuid primary key references public.contracts(id) on delete cascade,
  cost_chf numeric(12,2),
  price_chf numeric(12,2),
  billing_interval text check (billing_interval in ('monatlich','quartalsweise','jaehrlich','einmalig')),
  updated_at timestamptz not null default now()
);

create table public.licenses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  contract_id uuid references public.contracts(id) on delete set null,
  product text not null,
  vendor text,
  license_type text not null default 'abo' check (license_type in ('abo','kauf','oem','volumen','open_source')),
  quantity int not null default 1 check (quantity >= 0),
  assigned int not null default 0 check (assigned >= 0),
  start_date date,
  renewal_date date,
  license_reference text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.licenses (customer_id);
create trigger licenses_touch before update on public.licenses
for each row execute function public.touch_updated_at();

create table public.license_financials (
  license_id uuid primary key references public.licenses(id) on delete cascade,
  unit_cost_chf numeric(10,2),
  unit_price_chf numeric(10,2),
  billing_interval text check (billing_interval in ('monatlich','jaehrlich','einmalig')),
  updated_at timestamptz not null default now()
);

alter table public.files add constraint files_ticket_fk foreign key (ticket_id) references public.tickets(id) on delete cascade;
alter table public.files add constraint files_document_fk foreign key (document_id) references public.documents(id) on delete cascade;
alter table public.files add constraint files_asset_fk foreign key (asset_id) references public.assets(id) on delete cascade;
alter table public.files add constraint files_contract_fk foreign key (contract_id) references public.contracts(id) on delete cascade;

-- ---------------------------------------------------------------------
-- Kalender (eigene Termine; weitere Einträge werden aus Modulen abgeleitet)
-- ---------------------------------------------------------------------
create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  all_day boolean not null default false,
  customer_id uuid references public.customers(id) on delete cascade,
  ticket_id uuid references public.tickets(id) on delete set null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  location text,
  notes text,
  created_at timestamptz not null default now(),
  check (ends_at >= starts_at)
);
create index on public.calendar_events (user_id, starts_at);
