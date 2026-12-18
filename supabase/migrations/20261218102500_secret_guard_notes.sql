-- Keine Zugangsdaten in Notizfeldern (zusätzlich zur Prüfung in der Anwendung)
create or replace function public.looks_like_secret(p text) returns boolean
language sql immutable as $$
  select coalesce(p, '') ~* '(passwor[dt]|kennwort|pwd|passphrase|secret|api[_ -]?key|private key)\s*[:=]\s*\S{4,}'
      or coalesce(p, '') ~ '-----BEGIN [A-Z ]*PRIVATE KEY-----'
$$;


create or replace function public.notes_secret_guard() returns trigger
language plpgsql as $$
declare j jsonb := to_jsonb(new); k text;
begin
  foreach k in array tg_argv loop
    if public.looks_like_secret(j ->> k) then
      raise exception 'Bitte keine Passwörter oder Schlüssel speichern. Nur einen Verweis auf den Passwortmanager.';
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists assets_secret_guard on public.assets;
create trigger assets_secret_guard before insert or update on public.assets for each row execute function public.notes_secret_guard('notes');
drop trigger if exists contracts_secret_guard on public.contracts;
create trigger contracts_secret_guard before insert or update on public.contracts for each row execute function public.notes_secret_guard('notes');
drop trigger if exists licenses_secret_guard on public.licenses;
create trigger licenses_secret_guard before insert or update on public.licenses for each row execute function public.notes_secret_guard('notes', 'license_reference');
