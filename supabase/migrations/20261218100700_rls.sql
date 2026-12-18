-- =====================================================================
-- Row Level Security – zentrale Durchsetzung aller Berechtigungen
-- =====================================================================
-- Grundsatz:
--  * Anonyme Zugriffe: keinerlei Rechte auf Tabellen.
--  * Mitarbeitende: Zugriff gemäss has_perm() und can_access_customer().
--  * Kundenbenutzer: KEIN direkter Tabellenzugriff. Das Kundenportal
--    verwendet ausschliesslich die portal_*-Funktionen, die strikt auf den
--    eigenen Kunden filtern und nur freigegebene Felder liefern.
--  * Finanztabellen: nur mit expliziten Finanzrechten lesbar.

do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Ticket-Zugriff (Mitarbeitende)
create or replace function public.can_access_ticket(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.tickets t
    where t.id = tid and public.is_staff() and public.has_perm('tickets.view') and public.can_access_customer(t.customer_id)
  )
$$;

create or replace function public.can_access_project(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.projects p
    where p.id = pid and public.is_staff() and public.has_perm('projects.view') and public.can_access_customer(p.customer_id)
  )
$$;

create or replace function public.can_access_document(did uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.documents d
    where d.id = did and public.is_staff()
      and ((d.space = 'kb' and public.has_perm('kb.view')) or (d.space = 'customer' and public.has_perm('docs.view') and public.can_access_customer(d.customer_id)))
      and public.can_access_folder(d.folder_id)
  )
$$;

create or replace function public.can_edit_space(sp text, cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_staff() and case
    when sp = 'kb' then public.has_perm('kb.edit')
    else public.has_perm('docs.edit') and public.can_access_customer(cid)
  end
$$;

-- ---------------------------------------------------------------------
-- Rollen, Berechtigungen, Profile
-- ---------------------------------------------------------------------
create policy permissions_read on public.permissions for select to authenticated using (public.is_staff());
create policy roles_read on public.roles for select to authenticated using (public.is_staff());
create policy roles_write on public.roles for all to authenticated
  using (public.has_perm('admin.permissions')) with check (public.has_perm('admin.permissions'));
create policy role_permissions_read on public.role_permissions for select to authenticated using (public.is_staff());
create policy role_permissions_write on public.role_permissions for all to authenticated
  using (public.has_perm('admin.permissions')) with check (public.has_perm('admin.permissions'));

create policy profiles_read on public.profiles for select to authenticated using (
  id = auth.uid() or (public.is_staff() and kind = 'staff') or public.has_perm('admin.users')
);
create policy profiles_admin_update on public.profiles for update to authenticated
  using (public.has_perm('admin.users')) with check (public.has_perm('admin.users'));

create policy overrides_read on public.user_permission_overrides for select to authenticated
  using (user_id = auth.uid() or public.has_perm('admin.permissions'));
create policy overrides_write on public.user_permission_overrides for all to authenticated
  using (public.has_perm('admin.permissions')) with check (public.has_perm('admin.permissions'));

create policy uca_read on public.user_customer_access for select to authenticated
  using (user_id = auth.uid() or public.has_perm('admin.permissions'));
create policy uca_write on public.user_customer_access for all to authenticated
  using (public.has_perm('admin.permissions')) with check (public.has_perm('admin.permissions'));

-- Rechteausweitung verhindern: Rolle/Status nur mit Admin-Recht; niemand ändert seine eigene Rolle
create or replace function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if; -- Service/Systemkontext
  if (new.role_id is distinct from old.role_id or new.is_active is distinct from old.is_active or new.kind is distinct from old.kind
      or new.restrict_customers is distinct from old.restrict_customers or new.customer_id is distinct from old.customer_id) then
    if not public.has_perm('admin.users') then raise exception 'Keine Berechtigung'; end if;
    if new.id = auth.uid() and (new.role_id is distinct from old.role_id or new.is_active is distinct from old.is_active) then
      raise exception 'Die eigene Rolle kann nicht geändert werden';
    end if;
    -- Rollen mit Rechteverwaltung darf nur vergeben, wer selbst Rechte verwalten darf
    if new.role_id is distinct from old.role_id and exists (
      select 1 from public.role_permissions where role_id = new.role_id and permission_key = 'admin.permissions'
    ) and not public.has_perm('admin.permissions') then
      raise exception 'Keine Berechtigung, diese Rolle zu vergeben';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
for each row execute function public.profiles_guard();

-- Eigenes Profil anpassen (nur unkritische Felder)
create or replace function public.update_my_profile(p_full_name text, p_phone text, p_job_title text, p_theme text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set
    full_name = coalesce(nullif(trim(p_full_name), ''), full_name),
    phone = p_phone, job_title = p_job_title,
    theme = coalesce(p_theme, theme)
  where id = auth.uid();
end $$;

create or replace function public.update_my_preferences(p_sidebar_collapsed boolean, p_dashboard_layout jsonb, p_theme text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set
    sidebar_collapsed = coalesce(p_sidebar_collapsed, sidebar_collapsed),
    dashboard_layout = coalesce(p_dashboard_layout, dashboard_layout),
    theme = coalesce(p_theme, theme)
  where id = auth.uid();
end $$;

-- ---------------------------------------------------------------------
-- Kunden
-- ---------------------------------------------------------------------
create policy sla_read on public.sla_policies for select to authenticated using (public.is_staff());
create policy sla_write on public.sla_policies for all to authenticated
  using (public.has_perm('admin.settings')) with check (public.has_perm('admin.settings'));

create policy customers_read on public.customers for select to authenticated
  using (public.is_staff() and public.has_perm('customers.view') and public.can_access_customer(id));
create policy customers_insert on public.customers for insert to authenticated
  with check (public.is_staff() and public.has_perm('customers.manage') and not is_internal);
create policy customers_update on public.customers for update to authenticated
  using (public.has_perm('customers.manage') and public.can_access_customer(id))
  with check (public.has_perm('customers.manage') and public.can_access_customer(id));

create policy customer_domains_read on public.customer_domains for select to authenticated
  using (public.is_staff() and public.can_access_customer(customer_id));

create policy locations_read on public.locations for select to authenticated
  using (public.is_staff() and public.has_perm('customers.view') and public.can_access_customer(customer_id));
create policy locations_write on public.locations for all to authenticated
  using (public.has_perm('customers.manage') and public.can_access_customer(customer_id))
  with check (public.has_perm('customers.manage') and public.can_access_customer(customer_id));

create policy contacts_read on public.contacts for select to authenticated
  using (public.is_staff() and public.has_perm('customers.view') and public.can_access_customer(customer_id));
create policy contacts_write on public.contacts for all to authenticated
  using (public.has_perm('customers.manage') and public.can_access_customer(customer_id))
  with check (public.has_perm('customers.manage') and public.can_access_customer(customer_id));

create policy files_read on public.files for select to authenticated
  using (public.is_staff() and public.can_access_customer(customer_id)
    and (document_id is null or public.can_access_document(document_id)));
create policy files_insert on public.files for insert to authenticated
  with check (public.is_staff() and public.can_access_customer(customer_id) and uploaded_by = auth.uid());
create policy files_delete on public.files for delete to authenticated
  using (public.is_staff() and public.can_access_customer(customer_id) and (uploaded_by = auth.uid() or public.has_perm('customers.manage')));

-- ---------------------------------------------------------------------
-- Tickets
-- ---------------------------------------------------------------------
create policy ticket_categories_read on public.ticket_categories for select to authenticated using (public.is_staff());
create policy ticket_categories_write on public.ticket_categories for all to authenticated
  using (public.has_perm('admin.settings')) with check (public.has_perm('admin.settings'));

create policy tickets_read on public.tickets for select to authenticated
  using (public.is_staff() and public.has_perm('tickets.view') and public.can_access_customer(customer_id));
create policy tickets_insert on public.tickets for insert to authenticated
  with check (public.is_staff() and public.has_perm('tickets.edit') and public.can_access_customer(customer_id));
create policy tickets_update on public.tickets for update to authenticated
  using (public.is_staff() and public.has_perm('tickets.edit') and public.can_access_customer(customer_id))
  with check (public.is_staff() and public.has_perm('tickets.edit') and public.can_access_customer(customer_id));

create policy ticket_participants_read on public.ticket_participants for select to authenticated using (public.can_access_ticket(ticket_id));
create policy ticket_participants_write on public.ticket_participants for all to authenticated
  using (public.can_access_ticket(ticket_id) and public.has_perm('tickets.edit'))
  with check (public.can_access_ticket(ticket_id) and public.has_perm('tickets.edit'));

create policy ticket_messages_read on public.ticket_messages for select to authenticated using (public.can_access_ticket(ticket_id));
create policy ticket_messages_insert on public.ticket_messages for insert to authenticated
  with check (public.can_access_ticket(ticket_id) and public.has_perm('tickets.edit') and author_id = auth.uid() and direction = 'outbound');

create policy ticket_notes_read on public.ticket_notes for select to authenticated using (public.can_access_ticket(ticket_id));
create policy ticket_notes_insert on public.ticket_notes for insert to authenticated
  with check (public.can_access_ticket(ticket_id) and author_id = auth.uid());
create policy ticket_notes_update on public.ticket_notes for update to authenticated
  using (public.can_access_ticket(ticket_id) and author_id = auth.uid())
  with check (public.can_access_ticket(ticket_id) and author_id = auth.uid());
create policy ticket_notes_delete on public.ticket_notes for delete to authenticated
  using (public.can_access_ticket(ticket_id) and author_id = auth.uid());

create policy ticket_checklist_rw on public.ticket_checklist_items for all to authenticated
  using (public.can_access_ticket(ticket_id)) with check (public.can_access_ticket(ticket_id) and public.has_perm('tickets.edit'));

create policy ticket_events_read on public.ticket_events for select to authenticated using (public.can_access_ticket(ticket_id));
create policy ticket_events_insert on public.ticket_events for insert to authenticated
  with check (public.can_access_ticket(ticket_id) and actor_id = auth.uid());

create policy ticket_assets_rw on public.ticket_assets for all to authenticated
  using (public.can_access_ticket(ticket_id)) with check (public.can_access_ticket(ticket_id) and public.has_perm('tickets.edit'));

create policy reply_templates_read on public.reply_templates for select to authenticated using (public.is_staff());
create policy reply_templates_write on public.reply_templates for all to authenticated
  using (public.has_perm('admin.templates')) with check (public.has_perm('admin.templates'));

create policy saved_filters_own on public.saved_filters for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_staff());

-- ---------------------------------------------------------------------
-- Zeiterfassung und Finanzen
-- ---------------------------------------------------------------------
create policy service_categories_read on public.service_categories for select to authenticated using (public.is_staff());
create policy service_categories_write on public.service_categories for all to authenticated
  using (public.has_perm('finance.rates.edit')) with check (public.has_perm('finance.rates.edit'));

create policy service_rates_read on public.service_rates for select to authenticated using (public.has_perm('finance.rates.view'));
create policy service_rates_write on public.service_rates for all to authenticated
  using (public.has_perm('finance.rates.edit')) with check (public.has_perm('finance.rates.edit'));
create policy customer_rates_read on public.customer_rates for select to authenticated using (public.has_perm('finance.rates.view'));
create policy customer_rates_write on public.customer_rates for all to authenticated
  using (public.has_perm('finance.rates.edit')) with check (public.has_perm('finance.rates.edit'));
create policy customer_billing_read on public.customer_billing for select to authenticated using (public.has_perm('finance.rates.view'));
create policy customer_billing_write on public.customer_billing for all to authenticated
  using (public.has_perm('finance.rates.edit')) with check (public.has_perm('finance.rates.edit'));
create policy billing_settings_read on public.billing_settings for select to authenticated using (public.has_perm('finance.rates.view'));
create policy billing_settings_write on public.billing_settings for update to authenticated
  using (public.has_perm('finance.rates.edit')) with check (public.has_perm('finance.rates.edit'));

create policy time_entries_read on public.time_entries for select to authenticated using (
  public.is_staff() and (
    user_id = auth.uid()
    or (public.has_perm('time.others.view') and public.can_access_customer(customer_id))
    or (ticket_id is not null and public.can_access_ticket(ticket_id))
    or (project_id is not null and public.can_access_project(project_id))
  )
);
create policy time_entries_insert on public.time_entries for insert to authenticated with check (
  public.is_staff() and public.can_access_customer(customer_id) and (
    (user_id = auth.uid() and public.has_perm('time.own')) or public.has_perm('time.others.edit')
  )
);
create policy time_entries_update on public.time_entries for update to authenticated
  using (public.is_staff() and ((user_id = auth.uid() and public.has_perm('time.own')) or public.has_perm('time.others.edit')))
  with check (public.can_access_customer(customer_id) and ((user_id = auth.uid() and public.has_perm('time.own')) or public.has_perm('time.others.edit')));
create policy time_entries_delete on public.time_entries for delete to authenticated
  using (public.is_staff() and ((user_id = auth.uid() and public.has_perm('time.own')) or public.has_perm('time.others.edit')));

create policy time_entry_amounts_read on public.time_entry_amounts for select to authenticated using (public.has_perm('finance.revenue.view'));

create policy running_timers_own on public.running_timers for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_staff());

create policy invoices_read on public.invoices for select to authenticated
  using (public.has_perm('finance.billing') or public.has_perm('finance.revenue.view'));
create policy invoice_lines_read on public.invoice_lines for select to authenticated
  using (public.has_perm('finance.billing') or public.has_perm('finance.revenue.view'));
create policy invoice_corrections_read on public.invoice_corrections for select to authenticated
  using (public.has_perm('finance.billing') or public.has_perm('finance.revenue.view'));

-- ---------------------------------------------------------------------
-- Dokumentation und Wissensdatenbank
-- ---------------------------------------------------------------------
create policy doc_folders_read on public.doc_folders for select to authenticated using (
  public.is_staff()
  and ((space = 'kb' and public.has_perm('kb.view')) or (space = 'customer' and public.has_perm('docs.view') and public.can_access_customer(customer_id)))
  and public.can_access_folder(id)
);
create policy doc_folders_write on public.doc_folders for all to authenticated
  using (public.can_edit_space(space, customer_id) and public.can_access_folder(id))
  with check (public.can_edit_space(space, customer_id) and public.can_access_folder(parent_id));

create policy documents_read on public.documents for select to authenticated using (public.can_access_document(id));
create policy documents_insert on public.documents for insert to authenticated
  with check (public.can_edit_space(space, customer_id) and public.can_access_folder(folder_id));
create policy documents_update on public.documents for update to authenticated
  using (public.can_edit_space(space, customer_id) and public.can_access_document(id))
  with check (public.can_edit_space(space, customer_id) and public.can_access_folder(folder_id));

create policy document_versions_read on public.document_versions for select to authenticated using (public.can_access_document(document_id));

create policy document_links_rw on public.document_links for all to authenticated
  using (public.can_access_document(document_id))
  with check (public.can_access_document(document_id) and public.is_staff());

create policy folder_kb_links_rw on public.folder_kb_links for all to authenticated
  using (public.can_access_document(document_id) and exists (select 1 from public.doc_folders f where f.id = folder_id and public.can_access_customer(f.customer_id)))
  with check (public.has_perm('docs.edit') and public.can_access_document(document_id));

create policy favorites_own on public.favorites for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.can_access_document(document_id));

create policy doc_templates_read on public.doc_templates for select to authenticated using (public.is_staff());
create policy doc_templates_write on public.doc_templates for all to authenticated
  using (public.has_perm('admin.templates')) with check (public.has_perm('admin.templates'));

create policy doc_requirements_read on public.doc_requirements for select to authenticated
  using (public.is_staff() and public.has_perm('docs.view') and public.can_access_customer(customer_id));
create policy doc_requirements_write on public.doc_requirements for all to authenticated
  using (public.has_perm('docs.edit') and public.can_access_customer(customer_id))
  with check (public.has_perm('docs.edit') and public.can_access_customer(customer_id));

-- ---------------------------------------------------------------------
-- Inventar, Projekte, Wartungen, Verträge, Lizenzen, Kalender
-- ---------------------------------------------------------------------
create policy assets_read on public.assets for select to authenticated
  using (public.is_staff() and public.has_perm('assets.view') and public.can_access_customer(customer_id));
create policy assets_write on public.assets for all to authenticated
  using (public.has_perm('assets.manage') and public.can_access_customer(customer_id))
  with check (public.has_perm('assets.manage') and public.can_access_customer(customer_id));

create policy projects_read on public.projects for select to authenticated using (public.can_access_project(id));
create policy projects_insert on public.projects for insert to authenticated
  with check (public.has_perm('projects.manage') and public.can_access_customer(customer_id));
create policy projects_update on public.projects for update to authenticated
  using (public.can_access_project(id) and (public.has_perm('projects.manage') or lead_id = auth.uid()))
  with check (public.can_access_customer(customer_id));

create policy project_members_read on public.project_members for select to authenticated using (public.can_access_project(project_id));
create policy project_members_write on public.project_members for all to authenticated
  using (public.has_perm('projects.manage') and public.can_access_project(project_id))
  with check (public.has_perm('projects.manage') and public.can_access_project(project_id));

create policy project_tasks_read on public.project_tasks for select to authenticated using (public.can_access_project(project_id));
create policy project_tasks_write on public.project_tasks for all to authenticated
  using (public.can_access_project(project_id) and (
    public.has_perm('projects.manage')
    or exists (select 1 from public.project_members m where m.project_id = project_tasks.project_id and m.user_id = auth.uid())
    or exists (select 1 from public.projects p where p.id = project_tasks.project_id and p.lead_id = auth.uid())))
  with check (public.can_access_project(project_id));

create policy project_financials_read on public.project_financials for select to authenticated using (public.has_perm('finance.revenue.view'));
create policy project_financials_write on public.project_financials for all to authenticated
  using (public.has_perm('finance.revenue.view') and public.has_perm('projects.manage'))
  with check (public.has_perm('finance.revenue.view') and public.has_perm('projects.manage'));

create policy maintenance_plans_read on public.maintenance_plans for select to authenticated
  using (public.is_staff() and public.can_access_customer(customer_id));
create policy maintenance_plans_write on public.maintenance_plans for all to authenticated
  using (public.has_perm('maintenance.manage') and public.can_access_customer(customer_id))
  with check (public.has_perm('maintenance.manage') and public.can_access_customer(customer_id));
create policy maintenance_runs_read on public.maintenance_runs for select to authenticated
  using (exists (select 1 from public.maintenance_plans p where p.id = plan_id and public.is_staff() and public.can_access_customer(p.customer_id)));

create policy contracts_read on public.contracts for select to authenticated
  using (public.is_staff() and public.has_perm('contracts.view') and public.can_access_customer(customer_id));
create policy contracts_write on public.contracts for all to authenticated
  using (public.has_perm('contracts.manage') and public.can_access_customer(customer_id))
  with check (public.has_perm('contracts.manage') and public.can_access_customer(customer_id));
create policy contract_financials_read on public.contract_financials for select to authenticated using (public.has_perm('finance.contracts.view'));
create policy contract_financials_write on public.contract_financials for all to authenticated
  using (public.has_perm('finance.contracts.view') and public.has_perm('contracts.manage'))
  with check (public.has_perm('finance.contracts.view') and public.has_perm('contracts.manage'));

create policy licenses_read on public.licenses for select to authenticated
  using (public.is_staff() and public.has_perm('contracts.view') and public.can_access_customer(customer_id));
create policy licenses_write on public.licenses for all to authenticated
  using (public.has_perm('contracts.manage') and public.can_access_customer(customer_id))
  with check (public.has_perm('contracts.manage') and public.can_access_customer(customer_id));
create policy license_financials_read on public.license_financials for select to authenticated using (public.has_perm('finance.contracts.view'));
create policy license_financials_write on public.license_financials for all to authenticated
  using (public.has_perm('finance.contracts.view') and public.has_perm('contracts.manage'))
  with check (public.has_perm('finance.contracts.view') and public.has_perm('contracts.manage'));

create policy calendar_read on public.calendar_events for select to authenticated
  using (public.is_staff() and (customer_id is null or public.can_access_customer(customer_id)));
create policy calendar_write on public.calendar_events for all to authenticated
  using (user_id = auth.uid() or public.has_perm('admin.users'))
  with check (public.is_staff() and (customer_id is null or public.can_access_customer(customer_id)));

-- ---------------------------------------------------------------------
-- Plattform
-- ---------------------------------------------------------------------
create policy notifications_own_read on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_own_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_own_delete on public.notifications for delete to authenticated using (user_id = auth.uid());

create policy email_messages_read on public.email_messages for select to authenticated using (
  public.is_staff() and public.has_perm('tickets.view') and (customer_id is null or public.can_access_customer(customer_id))
);

create policy integrations_read on public.integrations for select to authenticated using (public.is_staff());
create policy integrations_write on public.integrations for update to authenticated
  using (public.has_perm('admin.integrations')) with check (public.has_perm('admin.integrations'));

create policy app_settings_read on public.app_settings for select to authenticated using (public.is_staff());
create policy app_settings_write on public.app_settings for update to authenticated
  using (public.has_perm('admin.settings')) with check (public.has_perm('admin.settings'));

create policy audit_read on public.audit_log for select to authenticated
  using (public.has_perm('audit.view') and (not is_financial or public.has_perm('finance.revenue.view')));

-- Views erben RLS über security_invoker
grant select on public.doc_requirement_status to authenticated;
