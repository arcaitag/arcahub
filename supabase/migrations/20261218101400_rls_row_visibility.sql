-- Lese-Policies ohne Selbst-Lookup: Bei INSERT ... RETURNING ist die neue Zeile
-- für STABLE-Funktionen noch nicht sichtbar. Die Prüfung erfolgt deshalb über
-- die Spalten der Zeile selbst (gleiche Regeln wie can_access_folder/-document/-project).

create or replace function public.folder_roles_ok(r uuid[]) returns boolean
language sql stable security definer set search_path = public as $$
  select cardinality(coalesce(r, '{}')) = 0
    or (select role_id from public.profiles where id = auth.uid()) = any (r)
    or public.has_perm('admin.permissions')
$$;
revoke execute on function public.folder_roles_ok(uuid[]) from public, anon;
grant execute on function public.folder_roles_ok(uuid[]) to authenticated;

drop policy if exists doc_folders_read on public.doc_folders;
create policy doc_folders_read on public.doc_folders for select to authenticated using (
  public.is_staff()
  and ((space = 'kb' and public.has_perm('kb.view')) or (space = 'customer' and public.has_perm('docs.view') and public.can_access_customer(customer_id)))
  and public.folder_roles_ok(restricted_role_ids)
  and public.can_access_folder(parent_id)
);

drop policy if exists documents_read on public.documents;
create policy documents_read on public.documents for select to authenticated using (
  public.is_staff()
  and ((space = 'kb' and public.has_perm('kb.view')) or (space = 'customer' and public.has_perm('docs.view') and public.can_access_customer(customer_id)))
  and public.can_access_folder(folder_id)
);

drop policy if exists projects_read on public.projects;
create policy projects_read on public.projects for select to authenticated using (
  public.is_staff() and public.has_perm('projects.view') and public.can_access_customer(customer_id)
);
