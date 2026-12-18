-- =====================================================================
-- Stammdaten: Berechtigungen, Standardrollen, Kategorien, Vorlagen
-- (gilt für alle Umgebungen, keine Kundendaten)
-- =====================================================================

insert into public.permissions (key, label, category, is_financial, sort, description) values
  ('tickets.view', 'Tickets sehen', 'Tickets', false, 10, null),
  ('tickets.edit', 'Tickets bearbeiten', 'Tickets', false, 11, 'Erstellen, bearbeiten, zuweisen, zusammenführen'),
  ('tickets.archive', 'Tickets archivieren', 'Tickets', false, 12, null),
  ('customers.view', 'Kunden sehen', 'Kunden', false, 20, null),
  ('customers.manage', 'Kunden verwalten', 'Kunden', false, 21, 'Stammdaten, Standorte, Ansprechpartner'),
  ('docs.view', 'Dokumentation sehen', 'Dokumentation', false, 30, null),
  ('docs.edit', 'Dokumentation bearbeiten', 'Dokumentation', false, 31, null),
  ('kb.view', 'Wissensdatenbank sehen', 'Dokumentation', false, 32, null),
  ('kb.edit', 'Wissensdatenbank bearbeiten', 'Dokumentation', false, 33, null),
  ('assets.view', 'Inventar sehen', 'Inventar', false, 40, null),
  ('assets.manage', 'Inventar verwalten', 'Inventar', false, 41, null),
  ('time.own', 'Eigene Arbeitszeiten erfassen', 'Zeiterfassung', false, 50, null),
  ('time.others.view', 'Fremde Arbeitszeiten sehen', 'Zeiterfassung', false, 51, null),
  ('time.others.edit', 'Fremde Arbeitszeiten bearbeiten', 'Zeiterfassung', false, 52, null),
  ('projects.view', 'Projekte sehen', 'Projekte', false, 60, null),
  ('projects.manage', 'Projekte verwalten', 'Projekte', false, 61, null),
  ('calendar.view', 'Kalender sehen', 'Arbeitsbereich', false, 65, null),
  ('maintenance.manage', 'Wartungen verwalten', 'Wartungen', false, 70, null),
  ('contracts.view', 'Verträge und Lizenzen sehen', 'Verträge', false, 80, null),
  ('contracts.manage', 'Verträge und Lizenzen verwalten', 'Verträge', false, 81, null),
  ('reports.view', 'Auswertungen sehen (ohne Beträge)', 'Auswertungen', false, 85, null),
  ('finance.rates.view', 'Stundenansätze sehen', 'Finanzen', true, 90, null),
  ('finance.rates.edit', 'Stundenansätze bearbeiten', 'Finanzen', true, 91, null),
  ('finance.revenue.view', 'Umsätze sehen', 'Finanzen', true, 92, 'Leistungsbeträge, Projektbudgets in CHF'),
  ('finance.contracts.view', 'Vertragsbeträge sehen', 'Finanzen', true, 93, 'Kosten und Verkaufspreise von Verträgen und Lizenzen'),
  ('finance.billing', 'Leistungen verrechnen', 'Finanzen', true, 94, 'Leistungsrapporte erstellen, freigeben, verbuchen'),
  ('finance.reports', 'Finanzielle Auswertungen', 'Finanzen', true, 95, null),
  ('admin.users', 'Mitarbeitende verwalten', 'Administration', false, 100, null),
  ('admin.permissions', 'Berechtigungen verwalten', 'Administration', false, 101, null),
  ('admin.templates', 'Vorlagen verwalten', 'Administration', false, 102, null),
  ('admin.automations', 'Automatisierungen verwalten', 'Administration', false, 103, null),
  ('admin.integrations', 'Integrationen verwalten', 'Administration', false, 104, null),
  ('admin.settings', 'Einstellungen verwalten', 'Administration', false, 105, null),
  ('audit.view', 'Audit-Log einsehen', 'Administration', false, 106, null),
  ('portal.company_tickets', 'Alle Tickets des Unternehmens sehen', 'Kundenportal', false, 200, null),
  ('portal.reports', 'Leistungsrapporte herunterladen', 'Kundenportal', false, 201, null);

insert into public.roles (key, name, description, kind, is_system) values
  ('superadmin', 'Superadministrator', 'Uneingeschränkter Zugriff', 'staff', true),
  ('geschaeftsleitung', 'Geschäftsleitung', 'Vollzugriff inkl. Finanzen', 'staff', true),
  ('teamleiter', 'Teamleiter', 'Operative Leitung ohne Finanzen', 'staff', true),
  ('it_mitarbeiter', 'IT-Mitarbeiter', 'Standardrolle für Technikerinnen und Techniker', 'staff', true),
  ('buchhaltung', 'Buchhaltung', 'Verrechnung und Finanzen', 'staff', true),
  ('lernender', 'Lernender', 'Eingeschränkte Bearbeitung', 'staff', true),
  ('extern', 'Externer Mitarbeiter', 'Nur zugewiesene Kunden', 'staff', true),
  ('kunde', 'Kunde', 'Kundenportal: eigene Tickets', 'customer', true),
  ('kundenadmin', 'Kundenadministrator', 'Kundenportal: alle Tickets des Unternehmens', 'customer', true);

insert into public.role_permissions (role_id, permission_key)
select r.id, p.key from public.roles r cross join public.permissions p
where (r.key = 'superadmin' and p.key not like 'portal.%')
   or (r.key = 'geschaeftsleitung' and p.key not like 'portal.%')
   or (r.key = 'teamleiter' and p.key in ('tickets.view','tickets.edit','tickets.archive','customers.view','customers.manage','docs.view','docs.edit','kb.view','kb.edit',
        'assets.view','assets.manage','time.own','time.others.view','time.others.edit','projects.view','projects.manage','calendar.view','maintenance.manage',
        'contracts.view','contracts.manage','reports.view','admin.templates','admin.automations'))
   or (r.key = 'it_mitarbeiter' and p.key in ('tickets.view','tickets.edit','customers.view','customers.manage','docs.view','docs.edit','kb.view','kb.edit',
        'assets.view','assets.manage','time.own','projects.view','calendar.view','maintenance.manage','contracts.view'))
   or (r.key = 'buchhaltung' and p.key in ('tickets.view','customers.view','time.own','time.others.view','projects.view','calendar.view','contracts.view','reports.view',
        'finance.rates.view','finance.revenue.view','finance.contracts.view','finance.billing','finance.reports'))
   or (r.key = 'lernender' and p.key in ('tickets.view','tickets.edit','customers.view','docs.view','kb.view','assets.view','time.own','projects.view','calendar.view','contracts.view'))
   or (r.key = 'extern' and p.key in ('tickets.view','tickets.edit','customers.view','docs.view','kb.view','assets.view','time.own','calendar.view'))
   or (r.key = 'kundenadmin' and p.key in ('portal.company_tickets','portal.reports'));

insert into public.sla_policies (name, description, is_default, response_minutes, resolution_minutes) values
  ('Standard', 'Standard-Reaktionszeiten', true, '{"tief":480,"normal":240,"hoch":60,"kritisch":30}', '{"tief":7200,"normal":2880,"hoch":480,"kritisch":240}'),
  ('Premium', 'Supportvertrag Premium', false, '{"tief":240,"normal":120,"hoch":30,"kritisch":15}', '{"tief":2880,"normal":1440,"hoch":240,"kritisch":120}'),
  ('Basis', 'Ohne Supportvertrag (nach Aufwand)', false, '{"tief":1440,"normal":480,"hoch":120,"kritisch":60}', '{"tief":10080,"normal":4320,"hoch":1440,"kritisch":480}');

insert into public.ticket_categories (name, sort) values
  ('Allgemein', 1), ('Arbeitsplatz', 2), ('Benutzerverwaltung', 3), ('Microsoft 365', 4), ('Netzwerk', 5), ('Server', 6),
  ('Drucker', 7), ('Telefonie', 8), ('Sicherheit', 9), ('Backup', 10), ('Applikationen', 11), ('Wartung', 12), ('Beschaffung', 13);

insert into public.service_categories (name, description, sort) values
  ('IT-Support', 'Support remote und vor Ort', 1),
  ('Engineering', 'Systemtechnik, Server, Netzwerk', 2),
  ('Projektleitung', 'Planung, Koordination, Leitung', 3);
insert into public.service_rates (service_category_id, rate_chf, valid_from)
select id, case name when 'IT-Support' then 145 when 'Engineering' then 165 else 185 end, date '2024-01-01'
from public.service_categories;

insert into public.billing_settings (id) values (true);
insert into public.app_settings (id) values (true);

insert into public.customers (name, short_name, is_internal, status, street, postal_code, city, phone, email, website, domains)
values ('Arca-IT intern', 'Arca-IT', true, 'aktiv', 'Wölflistrasse 5', '3006', 'Bern', '031 829 80 80', 'info@arca-it.ch', 'https://arca-it.ch', '{}');

insert into public.integrations (key, name, category, description) values
  ('microsoft_graph_mail', 'Microsoft 365 E-Mail (support@arca-it.ch)', 'E-Mail', 'Eingehende E-Mails als Tickets, Antworten aus dem Ticketsystem versenden (Microsoft Graph API).'),
  ('entra_sso', 'Microsoft Entra ID Single Sign-on', 'Authentifizierung', 'Anmeldung der Mitarbeitenden mit dem Microsoft-Konto der Arca-IT.'),
  ('microsoft365', 'Microsoft 365 Tenant-Daten', 'Cloud', 'Lizenzen und Benutzer aus Kunden-Tenants über GDAP/Graph abrufen.'),
  ('intune', 'Microsoft Intune', 'Geräteverwaltung', 'Geräteinventar aus Intune übernehmen.'),
  ('ninjaone', 'NinjaOne', 'RMM / Monitoring', 'Geräte synchronisieren und Alarme als Tickets erstellen.'),
  ('teamviewer', 'TeamViewer', 'Fernwartung', 'Sitzungen aus Tickets starten und Verbindungen protokollieren.'),
  ('unifi', 'UniFi', 'Netzwerk', 'Netzwerkgeräte und Clients aus dem UniFi-Controller übernehmen.'),
  ('fortigate', 'FortiGate', 'Firewall', 'Firewall-Informationen und Firmware-Stände abrufen.'),
  ('acronis', 'Acronis Cyber Protect', 'Backup', 'Backup-Status überwachen und Fehler als Tickets erstellen.'),
  ('pax8', 'Pax8', 'Lizenzen', 'Lizenzbestände und Abonnemente synchronisieren.'),
  ('bexio', 'Bexio', 'Buchhaltung', 'Verbuchte Leistungsrapporte als Rechnungen übergeben.');

insert into public.reply_templates (name, body) values
  ('Rückfrage Details', 'Guten Tag

Vielen Dank für Ihre Meldung. Damit wir das Problem rasch lösen können, benötigen wir noch folgende Angaben:

- Seit wann tritt das Problem auf?
- Betrifft es weitere Personen?
- Gibt es eine Fehlermeldung (gerne als Screenshot)?

Freundliche Grüsse'),
  ('Lösung bestätigen', 'Guten Tag

Wir haben das Problem behoben. Bitte prüfen Sie, ob nun alles wie gewünscht funktioniert. Falls nicht, antworten Sie einfach auf diese Nachricht.

Freundliche Grüsse'),
  ('Termin vor Ort', 'Guten Tag

Gerne schauen wir uns das vor Ort an. Passt Ihnen folgender Termin: [Datum, Uhrzeit]?

Freundliche Grüsse');

-- Ordnervorlagen
insert into public.doc_templates (kind, name, description, sort, structure, requirements) values
('ordner', 'Standard KMU', 'Bewährte Struktur für KMU mit lokaler und Cloud-Infrastruktur', 1,
 '[{"name":"01 Allgemeine Informationen","children":[{"name":"Ansprechpartner"},{"name":"Standorte"},{"name":"Externe Dienstleister"}]},
   {"name":"02 Netzwerk","children":[{"name":"Netzwerkplan"},{"name":"IP-Adressen"},{"name":"VLANs"},{"name":"Firewall"},{"name":"Switches"},{"name":"WLAN"},{"name":"Internetanschluss"}]},
   {"name":"03 Server","children":[{"name":"Active Directory"},{"name":"Fileserver"},{"name":"Virtuelle Maschinen"},{"name":"Freigaben und Berechtigungen"}]},
   {"name":"04 Microsoft 365","children":[{"name":"Tenant-Informationen"},{"name":"Entra ID"},{"name":"Exchange Online"},{"name":"Intune"},{"name":"SharePoint"},{"name":"Teams"}]},
   {"name":"05 Backup und Sicherheit","children":[{"name":"Backup-Konzept"},{"name":"Wiederherstellung"},{"name":"Notfallkonzept"}]},
   {"name":"06 Telefonie"},{"name":"07 Applikationen"},{"name":"08 Drucker"},{"name":"09 Anleitungen"},{"name":"10 Verträge und Lizenzen"},{"name":"11 Archiv"}]',
 '[{"label":"Ansprechpartner"},{"label":"Netzwerkplan"},{"label":"Firewall"},{"label":"Serverübersicht"},{"label":"Backup-Konzept","review_days":180},{"label":"Notfallkonzept"},{"label":"Microsoft 365"},{"label":"Telefonie"}]'),
('ordner', 'Arztpraxis', 'Praxis mit Praxissoftware, Medizingeräten und erhöhtem Datenschutz', 2,
 '[{"name":"01 Allgemeine Informationen","children":[{"name":"Ansprechpartner"},{"name":"Standorte"},{"name":"Externe Dienstleister"}]},
   {"name":"02 Netzwerk","children":[{"name":"Netzwerkplan"},{"name":"Firewall"},{"name":"WLAN"},{"name":"Internetanschluss"}]},
   {"name":"03 Praxissoftware","children":[{"name":"Praxisinformationssystem"},{"name":"Schnittstellen"},{"name":"Medizingeräte"}]},
   {"name":"04 Arbeitsplätze"},{"name":"05 Microsoft 365"},
   {"name":"06 Datenschutz und Sicherheit","children":[{"name":"Backup-Konzept"},{"name":"Notfallkonzept"},{"name":"Berechtigungskonzept"},{"name":"HIN-Anbindung"}]},
   {"name":"07 Telefonie"},{"name":"08 Drucker"},{"name":"09 Anleitungen"},{"name":"10 Verträge und Lizenzen"},{"name":"11 Archiv"}]',
 '[{"label":"Ansprechpartner"},{"label":"Netzwerkplan"},{"label":"Firewall"},{"label":"Praxissoftware"},{"label":"Backup-Konzept","review_days":180},{"label":"Notfallkonzept"},{"label":"Berechtigungskonzept"},{"label":"HIN-Anbindung"}]'),
('ordner', 'Hotel und Gastronomie', 'Hotelbetrieb mit Gäste-WLAN, PMS und Kassensystem', 3,
 '[{"name":"01 Allgemeine Informationen","children":[{"name":"Ansprechpartner"},{"name":"Standorte"},{"name":"Externe Dienstleister"}]},
   {"name":"02 Netzwerk","children":[{"name":"Netzwerkplan"},{"name":"VLANs"},{"name":"Firewall"},{"name":"Gäste-WLAN"},{"name":"Internetanschluss"}]},
   {"name":"03 Hotelsysteme","children":[{"name":"PMS"},{"name":"Kassensystem"},{"name":"Schliesssystem"},{"name":"TV und Entertainment"}]},
   {"name":"04 Server"},{"name":"05 Microsoft 365"},
   {"name":"06 Backup und Sicherheit","children":[{"name":"Backup-Konzept"},{"name":"Notfallkonzept"}]},
   {"name":"07 Telefonie"},{"name":"08 Drucker"},{"name":"09 Anleitungen"},{"name":"10 Verträge und Lizenzen"},{"name":"11 Archiv"}]',
 '[{"label":"Ansprechpartner"},{"label":"Netzwerkplan"},{"label":"Firewall"},{"label":"Gäste-WLAN"},{"label":"PMS"},{"label":"Backup-Konzept","review_days":180},{"label":"Notfallkonzept"},{"label":"Telefonie"}]'),
('ordner', 'Microsoft 365 Cloud', 'Reine Cloud-Umgebung ohne lokale Server', 4,
 '[{"name":"01 Allgemeine Informationen","children":[{"name":"Ansprechpartner"},{"name":"Standorte"}]},
   {"name":"02 Netzwerk","children":[{"name":"Firewall"},{"name":"WLAN"},{"name":"Internetanschluss"}]},
   {"name":"03 Microsoft 365","children":[{"name":"Tenant-Informationen"},{"name":"Entra ID"},{"name":"Exchange Online"},{"name":"Intune"},{"name":"SharePoint"},{"name":"Teams"},{"name":"Conditional Access"}]},
   {"name":"04 Backup und Sicherheit","children":[{"name":"Backup-Konzept"},{"name":"Notfallkonzept"}]},
   {"name":"05 Anleitungen"},{"name":"06 Verträge und Lizenzen"},{"name":"07 Archiv"}]',
 '[{"label":"Ansprechpartner"},{"label":"Microsoft 365"},{"label":"Entra ID"},{"label":"Intune"},{"label":"Backup-Konzept","review_days":180},{"label":"Notfallkonzept"}]'),
('ordner', 'Lokale Serverinfrastruktur', 'Klassische Umgebung mit Hypervisor und Domäne', 5,
 '[{"name":"01 Allgemeine Informationen","children":[{"name":"Ansprechpartner"},{"name":"Standorte"}]},
   {"name":"02 Netzwerk","children":[{"name":"Netzwerkplan"},{"name":"IP-Adressen"},{"name":"VLANs"},{"name":"Firewall"},{"name":"Switches"}]},
   {"name":"03 Server","children":[{"name":"Hypervisor"},{"name":"Active Directory"},{"name":"Fileserver"},{"name":"Virtuelle Maschinen"},{"name":"Freigaben und Berechtigungen"}]},
   {"name":"04 Backup und Sicherheit","children":[{"name":"Backup-Konzept"},{"name":"Wiederherstellung"},{"name":"Notfallkonzept"}]},
   {"name":"05 Applikationen"},{"name":"06 Anleitungen"},{"name":"07 Verträge und Lizenzen"},{"name":"08 Archiv"}]',
 '[{"label":"Netzwerkplan"},{"label":"Serverübersicht"},{"label":"Active Directory"},{"label":"Backup-Konzept","review_days":180},{"label":"Wiederherstellungstest","review_days":90},{"label":"Notfallkonzept"}]'),
('ordner', 'Leere Ordnerstruktur', 'Ohne vordefinierte Ordner', 99, '[]', '[]');

insert into public.doc_templates (kind, name, description, sort, content) values
('dokument', 'Firewall-Dokumentation', 'Hersteller, Firmware, Regeln, VPN', 1,
 '{"type":"doc","content":[{"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"Übersicht"}]},{"type":"table","content":[{"type":"tableRow","content":[{"type":"tableHeader","content":[{"type":"paragraph","content":[{"type":"text","text":"Eigenschaft"}]}]},{"type":"tableHeader","content":[{"type":"paragraph","content":[{"type":"text","text":"Wert"}]}]}]},{"type":"tableRow","content":[{"type":"tableCell","content":[{"type":"paragraph","content":[{"type":"text","text":"Hersteller / Modell"}]}]},{"type":"tableCell","content":[{"type":"paragraph"}]}]},{"type":"tableRow","content":[{"type":"tableCell","content":[{"type":"paragraph","content":[{"type":"text","text":"Firmware"}]}]},{"type":"tableCell","content":[{"type":"paragraph"}]}]},{"type":"tableRow","content":[{"type":"tableCell","content":[{"type":"paragraph","content":[{"type":"text","text":"Management-IP"}]}]},{"type":"tableCell","content":[{"type":"paragraph"}]}]},{"type":"tableRow","content":[{"type":"tableCell","content":[{"type":"paragraph","content":[{"type":"text","text":"Zugangsdaten"}]}]},{"type":"tableCell","content":[{"type":"paragraph","content":[{"type":"text","text":"Siehe Passwortmanager (Eintrag: …)"}]}]}]}]},{"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"Regeln und NAT"}]},{"type":"paragraph"},{"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"VPN"}]},{"type":"paragraph"}]}'),
('dokument', 'Backup-Konzept', 'Sicherungsziele, Aufbewahrung, Wiederherstellung', 2,
 '{"type":"doc","content":[{"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"Sicherungsumfang"}]},{"type":"paragraph"},{"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"Zeitplan und Aufbewahrung"}]},{"type":"paragraph"},{"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"Wiederherstellungstest"}]},{"type":"taskList","content":[{"type":"taskItem","attrs":{"checked":false},"content":[{"type":"paragraph","content":[{"type":"text","text":"Einzelne Datei wiederherstellen"}]}]},{"type":"taskItem","attrs":{"checked":false},"content":[{"type":"paragraph","content":[{"type":"text","text":"Komplette VM wiederherstellen"}]}]}]}]}'),
('dokument', 'Anleitung', 'Schritt-für-Schritt-Anleitung', 3,
 '{"type":"doc","content":[{"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"Ziel"}]},{"type":"paragraph"},{"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"Voraussetzungen"}]},{"type":"bulletList","content":[{"type":"listItem","content":[{"type":"paragraph"}]}]},{"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"Vorgehen"}]},{"type":"orderedList","content":[{"type":"listItem","content":[{"type":"paragraph"}]}]}]}');

-- Interne Ordnerstruktur
insert into public.doc_folders (space, customer_id, name, sort)
select 'customer', id, x.name, x.sort from public.customers, (values ('Interne Prozesse', 1), ('Infrastruktur Arca-IT', 2), ('Lieferanten', 3), ('Vorlagen', 4)) as x(name, sort)
where is_internal;

insert into public.doc_folders (space, name, sort)
select 'kb', x.name, x.sort from (values ('Microsoft 365', 1), ('Netzwerk und Firewall', 2), ('Server und Virtualisierung', 3),
  ('Backup', 4), ('Arbeitsplatz', 5), ('Telefonie', 6), ('Prozesse', 7), ('Bekannte Fehler', 8)) as x(name, sort);
