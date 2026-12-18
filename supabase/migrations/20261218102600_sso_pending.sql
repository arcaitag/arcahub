-- Microsoft-SSO: Neue Konten der eigenen Domäne warten auf Freigabe durch einen Admin
-- (bisher wurden sie sofort als IT-Mitarbeiter aktiviert). Rolle wird bei der Freigabe gewählt.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  invited_kind text := new.raw_app_meta_data ->> 'arca_kind';
  invited_role text := new.raw_app_meta_data ->> 'arca_role';
begin
  if invited_kind is not null then
    -- Durch Administratoren angelegt (app_metadata kann nur serverseitig gesetzt werden)
    insert into public.profiles (id, kind, email, full_name, role_id, is_active, customer_id, contact_id)
    values (new.id, invited_kind, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''),
      (select id from public.roles where key = invited_role), true,
      nullif(new.raw_app_meta_data ->> 'arca_customer_id', '')::uuid, nullif(new.raw_app_meta_data ->> 'arca_contact_id', '')::uuid)
    on conflict (id) do nothing;
  else
    -- Alle anderen Anmeldungen (auch Microsoft-SSO) bleiben gesperrt, bis ein Admin freigibt
    insert into public.profiles (id, kind, email, full_name, is_active)
    values (new.id, 'pending', new.email,
      coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), false)
    on conflict (id) do nothing;
  end if;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
