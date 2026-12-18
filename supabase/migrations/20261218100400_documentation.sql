-- =====================================================================
-- IT-Dokumentation, Wissensdatenbank, Vorlagen, Vollständigkeit
-- =====================================================================
-- space = 'customer' : Kundendokumentation (inkl. «Arca-IT intern» als interner Kunde)
-- space = 'kb'       : kundenunabhängige Wissensdatenbank

create table public.doc_folders (
  id uuid primary key default gen_random_uuid(),
  space text not null check (space in ('customer','kb')),
  customer_id uuid references public.customers(id) on delete cascade,
  parent_id uuid references public.doc_folders(id) on delete cascade,
  name text not null check (length(name) between 1 and 200),
  sort int not null default 0,
  -- Zugriff auf diesen Ordner (inkl. Unterordner) auf bestimmte Rollen beschränken
  restricted_role_ids uuid[] not null default '{}',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  check ((space = 'customer' and customer_id is not null) or (space = 'kb' and customer_id is null))
);
create index on public.doc_folders (customer_id, parent_id);
create index on public.doc_folders (space, parent_id);
create trigger doc_folders_touch before update on public.doc_folders
for each row execute function public.touch_updated_at();

-- Ordner darf nicht in einen eigenen Unterordner verschoben werden
create or replace function public.doc_folders_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  p public.doc_folders;
begin
  if new.parent_id is not null then
    select * into p from public.doc_folders where id = new.parent_id;
    if p.space <> new.space or p.customer_id is distinct from new.customer_id then
      raise exception 'Übergeordneter Ordner gehört zu einem anderen Bereich';
    end if;
    if tg_op = 'UPDATE' and exists (
      with recursive up as (
        select id, parent_id from public.doc_folders where id = new.parent_id
        union all
        select f.id, f.parent_id from public.doc_folders f join up on f.id = up.parent_id
      ) select 1 from up where id = new.id
    ) then
      raise exception 'Ein Ordner kann nicht in sich selbst verschoben werden';
    end if;
  end if;
  return new;
end $$;
create trigger doc_folders_guard before insert or update of parent_id on public.doc_folders
for each row execute function public.doc_folders_guard();

-- Zugriff auf Ordner: Kunde zugänglich und keine Rollenbeschränkung in der Kette
create or replace function public.can_access_folder(fid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  with recursive chain as (
    select id, parent_id, customer_id, space, restricted_role_ids from public.doc_folders where id = fid
    union all
    select f.id, f.parent_id, f.customer_id, f.space, f.restricted_role_ids
    from public.doc_folders f join chain c on f.id = c.parent_id
  )
  select case when fid is null then true else
    exists (select 1 from chain)
    and not exists (
      select 1 from chain c
      where cardinality(c.restricted_role_ids) > 0
        and not ((select role_id from public.profiles where id = auth.uid()) = any (c.restricted_role_ids))
        and not public.has_perm('admin.permissions')
    )
  end
$$;

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  space text not null check (space in ('customer','kb')),
  customer_id uuid references public.customers(id) on delete cascade,
  folder_id uuid references public.doc_folders(id) on delete set null,
  title text not null check (length(title) between 1 and 300),
  content jsonb not null default '{"type":"doc","content":[]}',
  content_text text not null default '',
  tags text[] not null default '{}',
  status text not null default 'aktuell' check (status in ('entwurf','aktuell','ueberpruefung','veraltet')),
  shared_with_customer boolean not null default false,
  review_interval_days int,
  reviewed_at timestamptz,
  version int not null default 1,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  search tsvector generated always as (
    setweight(to_tsvector('german', coalesce(title,'')), 'A') ||
    setweight(to_tsvector('german', public.tags_text(tags)), 'B') ||
    setweight(to_tsvector('german', coalesce(content_text,'')), 'C')
  ) stored,
  check ((space = 'customer' and customer_id is not null) or (space = 'kb' and customer_id is null))
);
create index on public.documents (customer_id, folder_id);
create index on public.documents (space, folder_id);
create index documents_search on public.documents using gin (search);
create index documents_title_trgm on public.documents using gin (title extensions.gin_trgm_ops);
create index documents_tags on public.documents using gin (tags);

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  version int not null,
  title text not null,
  content jsonb not null,
  content_text text not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (document_id, version)
);

-- Versionierung: bei inhaltlicher Änderung, höchstens alle 10 Minuten pro Autor eine neue Version
create or replace function public.documents_versioning() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  last_v public.document_versions;
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  if new.content is distinct from old.content or new.title is distinct from old.title then
    select * into last_v from public.document_versions where document_id = old.id order by version desc limit 1;
    if last_v.id is null or last_v.created_by is distinct from auth.uid() or last_v.created_at < now() - interval '10 minutes' then
      insert into public.document_versions (document_id, version, title, content, content_text, created_by)
      values (old.id, old.version, old.title, old.content, old.content_text, old.updated_by);
      new.version := old.version + 1;
    end if;
  end if;
  return new;
end $$;
create trigger documents_versioning before update on public.documents
for each row execute function public.documents_versioning();

-- Passwortschutz: Dokumentation darf keine Zugangsdaten enthalten
create or replace function public.documents_secret_guard() returns trigger
language plpgsql as $$
begin
  if new.content_text ~* '(passwor[dt]|kennwort|pwd|passphrase|secret|api[_ -]?key|private key)\s*[:=]\s*\S{4,}'
     or new.content_text ~ '-----BEGIN [A-Z ]*PRIVATE KEY-----' then
    raise exception 'Die Dokumentation scheint Zugangsdaten zu enthalten. Bitte nur auf den Passwortmanager verweisen.';
  end if;
  return new;
end $$;
create trigger documents_secret_guard before insert or update of content_text on public.documents
for each row execute function public.documents_secret_guard();

-- Verknüpfungen eines Dokuments zu Tickets, Geräten, Projekten, Wissensartikeln
create table public.document_links (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  target_type text not null check (target_type in ('ticket','asset','project','document')),
  target_id uuid not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (document_id, target_type, target_id)
);
create index on public.document_links (target_type, target_id);

-- Wissensartikel in einen Kundenordner einbinden, ohne zu duplizieren
create table public.folder_kb_links (
  folder_id uuid not null references public.doc_folders(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (folder_id, document_id)
);

create table public.favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, document_id)
);

-- Vorlagen für Ordnerstrukturen und Dokumente
create table public.doc_templates (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('ordner','dokument')),
  name text not null,
  description text,
  structure jsonb,       -- Ordnerbaum: [{ "name": "...", "children": [...] }]
  requirements jsonb,    -- Vorgaben zur Vollständigkeit: [{ "label": "...", "folder": "..." }]
  content jsonb,         -- Dokumentvorlage (Tiptap JSON)
  sort int not null default 0,
  created_at timestamptz not null default now()
);

-- Vollständigkeit pro Kunde
create table public.doc_requirements (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  label text not null,
  document_id uuid references public.documents(id) on delete set null,
  review_interval_days int not null default 365,
  not_applicable boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.doc_requirements (customer_id);

create or replace view public.doc_requirement_status with (security_invoker = true) as
select r.id, r.customer_id, r.label, r.document_id, r.review_interval_days, r.not_applicable, r.sort,
  d.title as document_title, d.updated_at as document_updated_at,
  case
    when r.not_applicable then 'nicht_relevant'
    when r.document_id is null or d.id is null or d.archived_at is not null then 'fehlt'
    when coalesce(d.reviewed_at, d.updated_at) < now() - make_interval(days => r.review_interval_days) then 'ueberpruefung'
    when d.status = 'entwurf' then 'unvollstaendig'
    else 'vollstaendig'
  end as status
from public.doc_requirements r
left join public.documents d on d.id = r.document_id;

-- Ordnerstruktur aus Vorlage anlegen
create or replace function public.apply_folder_template(p_customer uuid, p_template uuid) returns int
language plpgsql security definer set search_path = public as $$
declare
  t public.doc_templates;
  cnt int := 0;
  req jsonb;
  i int := 0;
begin
  if not (public.has_perm('docs.edit') and public.can_access_customer(p_customer)) then
    raise exception 'Keine Berechtigung';
  end if;
  select * into t from public.doc_templates where id = p_template and kind = 'ordner';
  if not found then raise exception 'Vorlage nicht gefunden'; end if;
  cnt := public._create_folder_tree(p_customer, null, coalesce(t.structure, '[]'::jsonb));
  for req in select * from jsonb_array_elements(coalesce(t.requirements, '[]'::jsonb)) loop
    i := i + 1;
    insert into public.doc_requirements (customer_id, label, review_interval_days, sort)
    select p_customer, req ->> 'label', coalesce((req ->> 'review_days')::int, 365), i
    where not exists (select 1 from public.doc_requirements x where x.customer_id = p_customer and x.label = req ->> 'label');
  end loop;
  return cnt;
end $$;

create or replace function public._create_folder_tree(p_customer uuid, p_parent uuid, nodes jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare
  n jsonb; fid uuid; cnt int := 0; i int := 0;
begin
  for n in select * from jsonb_array_elements(nodes) loop
    i := i + 1;
    select id into fid from public.doc_folders
      where customer_id = p_customer and parent_id is not distinct from p_parent and name = n ->> 'name' and archived_at is null;
    if fid is null then
      insert into public.doc_folders (space, customer_id, parent_id, name, sort, created_by)
      values ('customer', p_customer, p_parent, n ->> 'name', i, auth.uid()) returning id into fid;
      cnt := cnt + 1;
    end if;
    cnt := cnt + public._create_folder_tree(p_customer, fid, coalesce(n -> 'children', '[]'::jsonb));
  end loop;
  return cnt;
end $$;
revoke execute on function public._create_folder_tree(uuid, uuid, jsonb) from public, anon, authenticated;
