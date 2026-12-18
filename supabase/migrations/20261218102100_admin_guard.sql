-- Administration: zusätzliche Schutzregeln gegen Rechteausweitung

-- Individuelle Freigaben gelten nur für aktive Konten
create or replace function public.has_perm(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles pr where pr.id = auth.uid() and pr.is_active)
    and coalesce(
      (select o.granted from public.user_permission_overrides o where o.user_id = auth.uid() and o.permission_key = p),
      exists (
        select 1 from public.profiles pr
        join public.role_permissions rp on rp.role_id = pr.role_id
        where pr.id = auth.uid() and rp.permission_key = p
      )
    )
$$;

create or replace function public.role_is_privileged(p_role uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.role_permissions rp join public.permissions p on p.key = rp.permission_key
                 where rp.role_id = p_role and (p.is_financial or rp.permission_key in ('admin.permissions', 'admin.users')))
$$;

create or replace function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if; -- Service/Systemkontext
  if (new.role_id is distinct from old.role_id or new.is_active is distinct from old.is_active or new.kind is distinct from old.kind
      or new.restrict_customers is distinct from old.restrict_customers or new.customer_id is distinct from old.customer_id
      or new.contact_id is distinct from old.contact_id) then
    if not public.has_perm('admin.users') then raise exception 'Keine Berechtigung'; end if;
    if new.id = auth.uid() then raise exception 'Die eigene Rolle und den eigenen Status kann niemand selbst ändern'; end if;
    -- Rollen mit Finanz- oder Verwaltungsrechten darf nur vergeben, wer Rechte verwalten darf
    if new.role_id is distinct from old.role_id and public.role_is_privileged(new.role_id) and not public.has_perm('admin.permissions') then
      raise exception 'Keine Berechtigung, diese Rolle zu vergeben';
    end if;
    -- Konten mit solchen Rollen darf nur ändern, wer Rechte verwalten darf
    if public.role_is_privileged(old.role_id) and not public.has_perm('admin.permissions') then
      raise exception 'Keine Berechtigung, dieses Konto zu ändern';
    end if;
    -- Mindestens ein aktiver Superadministrator bleibt bestehen
    if exists (select 1 from public.roles r where r.id = old.role_id and r.key = 'superadmin') and old.is_active
       and (new.role_id is distinct from old.role_id or not new.is_active)
       and (select count(*) from public.profiles p join public.roles r on r.id = p.role_id where r.key = 'superadmin' and p.is_active) <= 1 then
      raise exception 'Der letzte aktive Superadministrator kann nicht entfernt werden';
    end if;
  end if;
  return new;
end $$;

-- Eigene Ausnahmen setzen ist nicht erlaubt
create or replace function public.overrides_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and coalesce(new.user_id, old.user_id) = auth.uid() then
    raise exception 'Eigene Berechtigungen können nicht selbst geändert werden';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists overrides_guard on public.user_permission_overrides;
create trigger overrides_guard before insert or update or delete on public.user_permission_overrides
for each row execute function public.overrides_guard();
drop trigger if exists uca_guard on public.user_customer_access;
create trigger uca_guard before insert or update or delete on public.user_customer_access
for each row execute function public.overrides_guard();

-- Rollen-Rechte: Systemrolle Superadministrator bleibt unverändert
create or replace function public.role_permissions_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and exists (select 1 from public.roles r where r.id = coalesce(new.role_id, old.role_id) and r.key = 'superadmin') then
    raise exception 'Die Rechte des Superadministrators sind fest';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists role_permissions_guard on public.role_permissions;
create trigger role_permissions_guard before insert or update or delete on public.role_permissions
for each row execute function public.role_permissions_guard();

-- Passwort zurücksetzen: Initialpasswort, Wechsel bei nächster Anmeldung erzwungen
create or replace function public.admin_reset_password(p_user uuid, p_password text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare pr public.profiles;
begin
  if not public.has_perm('admin.users') then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'Eigenes Passwort bitte unter Konto ändern'; end if;
  select * into pr from public.profiles where id = p_user;
  if not found then raise exception 'Benutzer nicht gefunden'; end if;
  if public.role_is_privileged(pr.role_id) and not public.has_perm('admin.permissions') then raise exception 'Keine Berechtigung, dieses Konto zu ändern'; end if;
  if length(coalesce(p_password, '')) < 12 then raise exception 'Das Initialpasswort muss mindestens 12 Zeichen lang sein'; end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now() where id = p_user;
  update public.profiles set must_change_password = true where id = p_user;
  insert into public.audit_log (table_name, record_id, action, actor_id, changed, customer_id)
  values ('profiles', p_user::text, 'update', auth.uid(), jsonb_build_object('passwort', jsonb_build_object('alt', 'gesetzt', 'neu', 'zurückgesetzt')), pr.customer_id);
end $$;
revoke execute on function public.admin_reset_password(uuid, text) from public, anon;
grant execute on function public.admin_reset_password(uuid, text) to authenticated;
revoke execute on function public.role_is_privileged(uuid) from public, anon;
grant execute on function public.role_is_privileged(uuid) to authenticated;

-- admin_create_user: Rollen mit Finanz- oder Verwaltungsrechten nur mit admin.permissions
create or replace function public.admin_create_user(p_email text, p_full_name text, p_role_key text, p_password text,
  p_customer uuid default null, p_contact uuid default null) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare
  r public.roles; new_id uuid := gen_random_uuid();
begin
  if not public.has_perm('admin.users') then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  select * into r from public.roles where key = p_role_key;
  if not found then raise exception 'Unbekannte Rolle'; end if;
  if public.role_is_privileged(r.id) and not public.has_perm('admin.permissions') then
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
