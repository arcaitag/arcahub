-- Entfernt ausschliesslich die fiktiven Beispieldaten (Seed), Stammdaten wie Rollen,
-- Berechtigungen, Vorlagen und Einstellungen bleiben erhalten. NUR für Test-/Demo-Umgebungen.
begin;
do $$ begin
  if exists (select 1 from auth.users where email not like '%@arca-hub.example') then
    raise exception 'Abbruch: Es existieren echte Benutzerkonten. Reset nur in reinen Demo-Umgebungen.';
  end if;
end $$;
set local arca.billing_bypass = 'on';
truncate public.invoice_corrections, public.invoice_lines, public.invoices, public.time_entry_amounts, public.time_entries, public.running_timers,
  public.document_versions, public.ticket_assets, public.ticket_participants, public.ticket_checklist_items, public.ticket_events, public.ticket_notes, public.ticket_messages,
  public.email_messages, public.document_links, public.folder_kb_links, public.favorites, public.files, public.maintenance_runs, public.maintenance_plans,
  public.doc_requirements, public.tickets, public.documents, public.project_tasks, public.project_members, public.project_financials, public.projects,
  public.contract_financials, public.contracts, public.license_financials, public.licenses, public.assets, public.calendar_events, public.notifications,
  public.reminder_log, public.saved_filters, public.audit_log, public.user_customer_access, public.customer_rates, public.customer_billing;
update public.customers set account_manager_id = null, deputy_id = null;
update public.doc_folders set created_by = null;
update public.reply_templates set created_by = null;
update public.integrations set approved_by = null;
delete from auth.users where email like '%@arca-hub.example';
delete from public.doc_folders where space = 'customer' and customer_id <> public.internal_customer_id();
delete from public.contacts;
delete from public.locations;
delete from public.customers where not is_internal;
delete from public.service_rates where valid_from >= date '2027-01-01';
commit;
