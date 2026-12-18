#!/usr/bin/env python3
"""
Erzeugt supabase/seed.sql mit vollständig fiktiven, miteinander verknüpften
Beispieldaten für Entwicklung und Test. Alle Namen, Domänen (.example) und
Adressen sind erfunden.

Aufruf: python3 scripts/generate-seed.py
Das Passwort der Testbenutzer wird NICHT im Code hinterlegt, sondern beim
Einspielen über die Einstellung arca.seed_password gesetzt.
"""
import json
import random
import uuid
from datetime import date, datetime, timedelta
from pathlib import Path

random.seed(20261218)
NS = uuid.UUID("6f1c2e4a-7a39-4f0e-9d0a-a7ca00000000")
TODAY = date(2026, 12, 18)


def uid(name: str) -> str:
    return str(uuid.uuid5(NS, name))


def q(v):
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, (dict, list)):
        return "'" + json.dumps(v, ensure_ascii=False).replace("'", "''") + "'::jsonb"
    if isinstance(v, (date, datetime)):
        return "'" + v.isoformat() + "'"
    return "'" + str(v).replace("'", "''") + "'"


def arr(values):
    return "array[" + ",".join(q(v) for v in values) + "]::text[]" if values else "'{}'::text[]"


out: list[str] = []
w = out.append

w("-- Automatisch erzeugt durch scripts/generate-seed.py – nur fiktive Daten")
w("-- Benötigt: set arca.seed_password = '...';  (wird vom Seed-Skript gesetzt)")
w("begin;")
w("do $$ begin if coalesce(current_setting('arca.seed_password', true), '') = '' then raise exception 'arca.seed_password fehlt'; end if; end $$;")

# ---------------------------------------------------------------- Benutzer
STAFF = [
    ("daniel.wyss", "Daniel Wyss", "geschaeftsleitung", "Geschäftsführer", 42),
    ("laura.meier", "Laura Meier", "teamleiter", "Teamleiterin Support", 42),
    ("sam.keller", "Sam Keller", "it_mitarbeiter", "System Engineer", 42),
    ("robin.frei", "Robin Frei", "it_mitarbeiter", "Supporttechniker", 42),
    ("nadia.rossi", "Nadia Rossi", "buchhaltung", "Buchhaltung und Administration", 25.2),
]
TEST_STAFF = [
    ("admin", "Systemadministrator", "superadmin", "Superadministrator", 0),
    ("tim.zuercher", "Tim Zürcher", "lernender", "Lernender Informatiker", 42),
    ("marco.bianchi", "Marco Bianchi", "extern", "Externer Netzwerkspezialist", 16.8),
]
staff_ids = {k: uid("user:" + k) for k, *_ in STAFF + TEST_STAFF}
TECHS = ["sam.keller", "robin.frei", "laura.meier", "daniel.wyss"]


def auth_user(key, email, name, app_meta):
    i = uid("user:" + key)
    w(
        "insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, "
        "created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change) values ("
        f"'00000000-0000-0000-0000-000000000000', {q(i)}, 'authenticated', 'authenticated', {q(email)}, "
        "extensions.crypt(current_setting('arca.seed_password'), extensions.gen_salt('bf')), now(), "
        f"{q(app_meta)}, {q({'full_name': name})}, now() - interval '200 days', now(), '', '', '', '');"
    )
    w(
        "insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at) values ("
        f"{q(uid('ident:' + key))}, {q(i)}, {q(i)}, {q({'sub': i, 'email': email, 'email_verified': True})}, 'email', now(), now(), now());"
    )
    return i


for key, name, role, title, hours in STAFF + TEST_STAFF:
    auth_user(key, f"{key}@arca-hub.example", name, {"provider": "email", "providers": ["email"], "arca_kind": "staff", "arca_role": role})
    w(f"update public.profiles set job_title = {q(title)}, weekly_hours = {hours}, phone = {q('031 829 80 ' + str(random.randint(10, 99)))} where id = {q(staff_ids[key])};")

# ---------------------------------------------------------------- Kunden
CUSTOMERS = [
    # key, name, short, street, plz, city, industry, template, domain, sla
    ("alpenblick", "Alpenblick Hotel AG", "Alpenblick", "Höheweg 41", "3800", "Interlaken", "Hotellerie", "Hotel und Gastronomie", "alpenblick-hotel.example", "Premium"),
    ("nova", "Nova Treuhand GmbH", "Nova", "Monbijoustrasse 22", "3011", "Bern", "Treuhand", "Standard KMU", "nova-treuhand.example", "Standard"),
    ("sonnental", "Praxis Sonnental", "Sonnental", "Thunstrasse 118", "3074", "Muri bei Bern", "Gesundheitswesen", "Arztpraxis", "praxis-sonnental.example", "Premium"),
    ("helvetia", "Helvetia Montage AG", "Helvetia", "Industriestrasse 7", "3600", "Thun", "Industrie", "Lokale Serverinfrastruktur", "helvetia-montage.example", "Standard"),
    ("aarberg", "Bäckerei Aarberg AG", "Aarberg", "Stadtplatz 3", "3270", "Aarberg", "Gastronomie", "Microsoft 365 Cloud", "baeckerei-aarberg.example", "Basis"),
    ("graf", "Graf & Partner Rechtsanwälte", "Graf", "Bundesgasse 16", "3011", "Bern", "Recht", "Standard KMU", "graf-partner.example", "Standard"),
    ("seeberg", "Gemeindeverwaltung Seeberg", "Seeberg", "Dorfstrasse 1", "3365", "Seeberg", "Öffentliche Verwaltung", "Lokale Serverinfrastruktur", "seeberg-gemeinde.example", "Premium"),
    ("lorraine", "Dentalzentrum Lorraine", "Lorraine", "Lorrainestrasse 9", "3013", "Bern", "Gesundheitswesen", "Arztpraxis", "dental-lorraine.example", "Standard"),
    ("velohuber", "Velo Huber GmbH", "Velo Huber", "Bahnhofstrasse 54", "2502", "Biel/Bienne", "Detailhandel", "Microsoft 365 Cloud", "velo-huber.example", "Basis"),
    ("rahmen", "Rahmen Architektur AG", "Rahmen", "Hauptgasse 12", "4500", "Solothurn", "Architektur", "Lokale Serverinfrastruktur", "rahmen-architektur.example", "Standard"),
]
cust = {}
for idx, (k, name, short, street, plz, city, ind, tpl, dom, sla) in enumerate(CUSTOMERS):
    cid = uid("cust:" + k)
    cust[k] = dict(id=cid, name=name, short=short, dom=dom, tpl=tpl, city=city, plz=plz, street=street)
    am = TECHS[idx % 3]
    dep = TECHS[(idx + 1) % 3]
    w(
        "insert into public.customers (id, number, name, short_name, street, postal_code, city, phone, email, website, domains, industry, "
        "opening_hours, support_hours, account_manager_id, deputy_id, sla_policy_id, support_agreement, internal_notes, password_manager_ref, created_at) values ("
        f"{q(cid)}, {q('K-' + str(10002 + idx))}, {q(name)}, {q(short)}, {q(street)}, {q(plz)}, {q(city)}, "
        f"{q('0' + random.choice(['31', '33', '32']) + ' ' + str(random.randint(300, 999)) + ' ' + str(random.randint(10, 99)) + ' ' + str(random.randint(10, 99)))}, "
        f"{q('info@' + dom)}, {q('https://www.' + dom)}, {arr([dom])}, {q(ind)}, "
        f"{q('Mo–Fr 08:00–12:00, 13:30–17:30' if ind != 'Hotellerie' else '24/7 (Rezeption)')}, {q('Mo–Fr 07:30–18:00')}, "
        f"{q(staff_ids[am])}, {q(staff_ids[dep])}, (select id from public.sla_policies where name = {q(sla)}), "
        f"{q('Supportvertrag ' + sla)}, {q('Schlüssel für Serverraum beim Empfang. Änderungen am Netzwerk immer mit der Geschäftsleitung abstimmen.' if idx % 2 == 0 else None)}, "
        f"{q('Passwortmanager › Kunden › ' + name)}, now() - interval '{400 - idx * 20} days');"
    )
w("select setval('public.customer_number_seq', 10012);")

FIRST = ["Andrea", "Thomas", "Monika", "Peter", "Sabine", "Lukas", "Claudia", "Reto", "Barbara", "Stefan", "Corinne", "Urs", "Simone", "Beat", "Nicole", "Michael", "Franziska", "Christian", "Heidi", "Patrick", "Jasmin", "Roger", "Esther", "Marcel"]
LAST = ["Zimmermann", "Steiner", "Gerber", "Moser", "Fischer", "Bühler", "Brunner", "Schmid", "Hofer", "Lehmann", "Studer", "Bieri", "Kunz", "Wenger", "Marti", "Baumann", "Roth", "Graf", "Aebi", "Siegenthaler"]
ROLES = ["Geschäftsführer/in", "Administration", "Leitung Finanzen", "Empfang", "Praxisleitung", "Sachbearbeitung", "Projektleitung", "IT-Verantwortliche/r"]

contacts = {}
locations = {}
for k, c in cust.items():
    # Standorte
    locs = [("Hauptsitz", c["street"], c["plz"], c["city"], True)]
    if k in ("alpenblick", "helvetia", "seeberg"):
        locs.append(("Aussenstelle" if k != "alpenblick" else "Personalhaus", "Nebenweg " + str(random.randint(1, 30)), c["plz"], c["city"], False))
    locations[k] = []
    for i, (ln, st, plz, city, prim) in enumerate(locs):
        lid = uid(f"loc:{k}:{i}")
        locations[k].append(lid)
        w(f"insert into public.locations (id, customer_id, name, street, postal_code, city, is_primary) values ({q(lid)}, {q(c['id'])}, {q(ln)}, {q(st)}, {q(plz)}, {q(city)}, {q(prim)});")
    contacts[k] = []
    for i in range(random.randint(3, 5)):
        fn, ln = random.choice(FIRST), random.choice(LAST)
        ctid = uid(f"contact:{k}:{i}")
        contacts[k].append((ctid, f"{fn} {ln}"))
        email = f"{fn.lower()}.{ln.lower()}@{c['dom']}".replace("ü", "ue").replace("ö", "oe").replace("ä", "ae")
        w(
            "insert into public.contacts (id, customer_id, location_id, first_name, last_name, email, phone, mobile, job_title, is_primary, is_escalation) values ("
            f"{q(ctid)}, {q(c['id'])}, {q(locations[k][0])}, {q(fn)}, {q(ln)}, {q(email)}, {q('031 ' + str(random.randint(300, 999)) + ' ' + str(random.randint(10, 99)) + ' ' + str(random.randint(10, 99)))}, "
            f"{q('07' + random.choice(['6', '7', '8', '9']) + ' ' + str(random.randint(100, 999)) + ' ' + str(random.randint(10, 99)) + ' ' + str(random.randint(10, 99)))}, {q(ROLES[i % len(ROLES)])}, {q(i == 0)}, {q(i == 1)});"
        )

# Kundenbenutzer für das Portal
PORTAL = [("alpenblick", 0, "kundenadmin"), ("sonnental", 0, "kunde"), ("nova", 1, "kunde")]
for k, ci, role in PORTAL:
    ctid, cname = contacts[k][ci]
    key = f"portal.{k}"
    auth_user(key, f"portal.{k}@arca-hub.example", cname,
              {"provider": "email", "providers": ["email"], "arca_kind": "customer", "arca_role": role,
               "arca_customer_id": cust[k]["id"], "arca_contact_id": ctid})
    staff_ids[key] = uid("user:" + key)

# Externer Mitarbeiter: nur zwei Kunden
w(f"update public.profiles set restrict_customers = true where id = {q(staff_ids['marco.bianchi'])};")
for k in ("helvetia", "rahmen"):
    w(f"insert into public.user_customer_access (user_id, customer_id) values ({q(staff_ids['marco.bianchi'])}, {q(cust[k]['id'])});")

# Kundenspezifische Ansätze und Verrechnungsregeln
w(f"insert into public.customer_rates (customer_id, service_category_id, rate_chf, valid_from) select {q(cust['seeberg']['id'])}, id, case name when 'IT-Support' then 135 when 'Engineering' then 155 else 175 end, '2024-01-01' from public.service_categories;")
w(f"insert into public.customer_rates (customer_id, service_category_id, rate_chf, valid_from) select {q(cust['alpenblick']['id'])}, id, 140, '2026-10-01' from public.service_categories where name = 'IT-Support';")
w("insert into public.service_rates (service_category_id, rate_chf, valid_from) select id, 150, '2027-01-01' from public.service_categories where name = 'IT-Support';")
for k, flat, hrs, rnd in [("alpenblick", 890, 6, 15), ("sonnental", 650, 4, 5), ("seeberg", 1200, 10, 15), ("nova", 0, None, 15), ("graf", 0, None, 10)]:
    w(f"insert into public.customer_billing (customer_id, monthly_flat_chf, included_hours, rounding_minutes, rounding_mode) values ({q(cust[k]['id'])}, {flat or 'null'}, {hrs if hrs else 'null'}, {rnd}, 'auf');")

# Dokumentationsstruktur aus Vorlagen
for k, c in cust.items():
    w("select set_config('request.jwt.claims', " + q(json.dumps({"sub": staff_ids['laura.meier'], "role": "authenticated"})) + ", true);")
    w(f"select public.apply_folder_template({q(c['id'])}, (select id from public.doc_templates where name = {q(c['tpl'])}));")
w("select set_config('request.jwt.claims', '', true);")

# ---------------------------------------------------------------- Inventar (80)
ASSET_PLAN = [
    ("firewall", "FW", ["Fortinet|FortiGate 60F|FortiOS 7.4.5", "Fortinet|FortiGate 40F|FortiOS 7.2.10", "Sophos|XGS 2100|SFOS 21.0"]),
    ("switch", "SW", ["Ubiquiti|USW-Pro-24-PoE|UniFi 7.1", "HPE Aruba|Instant On 1930|1.0.9"]),
    ("access_point", "AP", ["Ubiquiti|U7 Pro|UniFi 7.0", "Ubiquiti|U6 Lite|UniFi 6.6"]),
    ("server", "SRV", ["Dell|PowerEdge R650|VMware ESXi 8.0", "HPE|ProLiant DL360 Gen11|Windows Server 2022"]),
    ("vm", "VM", ["VMware|Virtuelle Maschine|Windows Server 2022", "Microsoft|Hyper-V VM|Windows Server 2019"]),
    ("notebook", "NB", ["Lenovo|ThinkPad T14 Gen 4|Windows 11 Pro 23H2", "HP|EliteBook 840 G10|Windows 11 Pro 23H2", "Apple|MacBook Air M3|macOS 15"]),
    ("computer", "PC", ["Lenovo|ThinkCentre M70q|Windows 11 Pro 23H2", "HP|Elite Mini 800 G9|Windows 11 Pro 23H2"]),
    ("drucker", "PRN", ["HP|Color LaserJet M479fdw|", "Kyocera|ECOSYS MA4000cifx|", "Brother|MFC-L8900CDW|"]),
    ("nas", "NAS", ["Synology|DS923+|DSM 7.2"]),
    ("usv", "USV", ["APC|Smart-UPS 1500|"]),
    ("monitor", "MON", ["Dell|P2723DE|", "Lenovo|ThinkVision T27h|"]),
    ("smartphone", "MOB", ["Apple|iPhone 15|iOS 18", "Samsung|Galaxy S24|Android 15"]),
    ("telefonanlage", "PBX", ["Swisscom|Smart Business Connect|", "3CX|Hosted PBX|V20"]),
    ("software", "SW", ["Microsoft|Microsoft 365 Business Premium|", "Acronis|Cyber Protect Cloud|"]),
]
# Verteilung: 80 Geräte
DIST = {
    "alpenblick": 12, "nova": 7, "sonnental": 9, "helvetia": 10, "aarberg": 5,
    "graf": 7, "seeberg": 11, "lorraine": 7, "velohuber": 4, "rahmen": 8,
}
assets = {k: [] for k in cust}
n = 0
for k, cnt in DIST.items():
    c = cust[k]
    subnet = f"192.168.{10 + list(cust).index(k)}"
    base = ["firewall", "switch", "access_point"]
    if c["tpl"] in ("Lokale Serverinfrastruktur", "Standard KMU", "Hotel und Gastronomie", "Arztpraxis"):
        base += ["server", "vm", "nas"]
    seq = base + ["notebook", "computer", "drucker", "notebook", "usv", "monitor", "smartphone", "telefonanlage", "computer", "access_point", "notebook", "vm", "software"]
    for j in range(cnt):
        cat = seq[j % len(seq)]
        plan = next(p for p in ASSET_PLAN if p[0] == cat)
        manu, model, osv = random.choice(plan[2]).split("|")
        n += 1
        aid = uid(f"asset:{k}:{j}")
        prefix = c["name"].split()[0][:3].upper().replace("Ä", "A")
        name = f"{prefix}-{plan[1]}{j + 1:02d}"
        user = random.choice(contacts[k])[1] if cat in ("notebook", "computer", "smartphone", "monitor") else None
        ip = f"{subnet}.{ {'firewall': 1, 'switch': 2, 'server': 10, 'nas': 20, 'vm': 11 + j}.get(cat, 50 + j) }" if cat not in ("software", "monitor", "smartphone", "telefonanlage") else None
        mac = ":".join(f"{random.randint(0, 255):02x}" for _ in range(6)) if ip else None
        pdate = TODAY - timedelta(days=random.randint(120, 1800))
        warranty = pdate + timedelta(days=365 * random.choice([3, 3, 5]))
        if j == 0 and k in ("alpenblick", "nova"):
            warranty = TODAY + timedelta(days=random.randint(5, 25))  # bald ablaufend
        status = "in_betrieb" if random.random() > 0.08 else random.choice(["lager", "reparatur"])
        life = "ersatz_geplant" if (TODAY - pdate).days > 1500 else "aktiv"
        assets[k].append((aid, name, cat))
        w(
            "insert into public.assets (id, inventory_number, name, category, customer_id, location_id, user_name, manufacturer, model, serial_number, operating_system, cpu, ram_gb, storage_gb, "
            "ip_address, mac_address, vlan, purchase_date, warranty_until, supplier, status, lifecycle, notes) values ("
            f"{q(aid)}, {q(f'INV-{n:05d}')}, {q(name)}, {q(cat)}, {q(c['id'])}, {q(random.choice(locations[k]))}, {q(user)}, {q(manu)}, {q(model)}, "
            f"{q(''.join(random.choice('ABCDEFGHJKLMNPQRSTUVWXYZ0123456789') for _ in range(10)))}, {q(osv or None)}, "
            f"{q('Intel Core i7-1365U' if cat in ('notebook', 'computer') else ('Intel Xeon Silver 4314' if cat == 'server' else None))}, "
            f"{16 if cat in ('notebook', 'computer') else (128 if cat == 'server' else (32 if cat == 'vm' else 'null'))}, "
            f"{512 if cat in ('notebook', 'computer') else (4800 if cat == 'server' else (16000 if cat == 'nas' else (200 if cat == 'vm' else 'null')))}, "
            f"{q(ip)}, {q(mac)}, {q('10' if cat in ('server', 'vm', 'nas') else ('20' if cat in ('computer', 'notebook', 'drucker') else ('1' if ip else None)))}, "
            f"{q(pdate)}, {q(warranty)}, {q(random.choice(['Also Schweiz AG', 'Ingram Micro', 'Brack.ch Business', 'Littlebit']))}, {q(status)}, {q(life)}, "
            f"{q('Firmware-Update im nächsten Wartungsfenster einplanen.' if cat == 'firewall' else None)});"
        )
w(f"select setval('public.asset_number_seq', {n});")
assert n == 80, n

# ---------------------------------------------------------------- Projekte (5)
PROJECTS = [
    ("helvetia", "Servermigration auf Windows Server 2025", "sam.keller", "aktiv", -60, 45, 120, 22000, ["Bestandesaufnahme", "Neue Hardware bereitstellen", "Active Directory migrieren", "Fileserver migrieren", "Altsystem ausser Betrieb nehmen"]),
    ("nova", "Microsoft-365-Migration", "laura.meier", "aktiv", -30, 30, 80, 14500, ["Tenant vorbereiten", "Postfächer migrieren", "SharePoint-Struktur aufbauen", "Schulung Mitarbeitende"]),
    ("alpenblick", "Netzwerkerneuerung Hotel", "sam.keller", "aktiv", -45, 60, 140, 38000, ["Ausleuchtung WLAN", "VLAN-Konzept", "Switches ersetzen", "Gäste-WLAN mit Captive Portal", "Abnahme"]),
    ("sonnental", "Arbeitsplatz-Rollout Windows 11", "robin.frei", "geplant", 14, 70, 60, 9800, ["Image erstellen", "Pilotgeräte", "Rollout Empfang", "Rollout Behandlungszimmer"]),
    ("seeberg", "Backup-Erneuerung Gemeinde", "laura.meier", "abgeschlossen", -150, -20, 40, 7600, ["Konzept", "Installation Acronis", "Wiederherstellungstest"]),
]
projects = {}
for i, (k, name, lead, status, s, e, bh, bchf, tasks) in enumerate(PROJECTS):
    pid = uid(f"project:{i}")
    projects[k] = pid
    w(
        "insert into public.projects (id, number, name, customer_id, lead_id, description, status, start_date, end_date, budget_hours) values ("
        f"{q(pid)}, {q('P-' + str(101 + i))}, {q(name)}, {q(cust[k]['id'])}, {q(staff_ids[lead])}, "
        f"{q('Projekt ' + name + ' für ' + cust[k]['name'] + '. Ziel ist eine stabile, dokumentierte und wartbare Lösung.')}, {q(status)}, "
        f"{q(TODAY + timedelta(days=s))}, {q(TODAY + timedelta(days=e))}, {bh});"
    )
    w(f"insert into public.project_financials (project_id, budget_chf) values ({q(pid)}, {bchf});")
    for m in {lead, "sam.keller", "robin.frei"}:
        w(f"insert into public.project_members (project_id, user_id) values ({q(pid)}, {q(staff_ids[m])}) on conflict do nothing;")
    for j, t in enumerate(tasks):
        done_ratio = {"abgeschlossen": 1, "aktiv": 0.45, "geplant": 0}[status]
        st = "erledigt" if j < len(tasks) * done_ratio else ("in_arbeit" if j == int(len(tasks) * done_ratio) and status == "aktiv" else "offen")
        w(
            "insert into public.project_tasks (id, project_id, title, status, is_milestone, assignee_id, due_date, estimate_hours, sort) values ("
            f"{q(uid(f'ptask:{i}:{j}'))}, {q(pid)}, {q(t)}, {q(st)}, {q(j in (0, len(tasks) - 1))}, {q(staff_ids[random.choice([lead, 'sam.keller', 'robin.frei'])])}, "
            f"{q(TODAY + timedelta(days=s + (e - s) * (j + 1) // len(tasks)))}, {random.choice([4, 8, 12, 16])}, {j});"
        )
w("select setval('public.project_number_seq', 106);")

# ---------------------------------------------------------------- Tickets (40)
TICKET_TEXTS = [
    ("Outlook synchronisiert nicht", "Microsoft 365", "Seit heute Morgen werden in Outlook keine neuen E-Mails mehr angezeigt. Im Webmail sind sie sichtbar."),
    ("Drucker im Empfang nicht erreichbar", "Drucker", "Der Drucker am Empfang druckt nicht mehr. Fehlermeldung: Drucker offline."),
    ("Neuen Benutzer einrichten", "Benutzerverwaltung", "Per 1. des Monats beginnt eine neue Mitarbeiterin. Bitte Konto, Postfach und Notebook vorbereiten."),
    ("VPN-Verbindung unterbrochen", "Netzwerk", "Die VPN-Verbindung aus dem Homeoffice bricht alle paar Minuten ab."),
    ("Teams-Audioproblem", "Telefonie", "Bei Teams-Anrufen hört das Gegenüber nur abgehackt."),
    ("Fileserver langsam", "Server", "Das Öffnen von Dateien auf dem Laufwerk P: dauert sehr lange."),
    ("Passwort zurücksetzen", "Benutzerverwaltung", "Ein Mitarbeiter hat sein Konto gesperrt und benötigt ein neues Passwort."),
    ("WLAN im Sitzungszimmer schwach", "Netzwerk", "Im Sitzungszimmer im 2. OG bricht das WLAN regelmässig ab."),
    ("Backup-Job fehlgeschlagen", "Backup", "Die nächtliche Sicherung meldet einen Fehler bei der Datenbank-VM."),
    ("Phishing-Mail erhalten", "Sicherheit", "Mehrere Mitarbeitende haben eine verdächtige E-Mail mit Rechnungsanhang erhalten."),
    ("Bildschirm flackert", "Arbeitsplatz", "Der zweite Bildschirm am Arbeitsplatz flackert sporadisch."),
    ("Lizenz für Adobe Acrobat", "Beschaffung", "Wir benötigen eine zusätzliche Acrobat-Pro-Lizenz für die Buchhaltung."),
    ("Kassensystem startet nicht", "Applikationen", "Die Kasse im Restaurant bleibt beim Start hängen."),
    ("Zertifikatswarnung im Browser", "Sicherheit", "Beim Aufruf des Intranets erscheint eine Zertifikatswarnung."),
    ("Neues Notebook für Geschäftsleitung", "Beschaffung", "Bitte Offerte und Bereitstellung eines neuen Notebooks."),
    ("Freigegebener Kalender fehlt", "Microsoft 365", "Der gemeinsame Kalender des Teams wird nicht mehr angezeigt."),
    ("Scan-to-Mail funktioniert nicht", "Drucker", "Gescannte Dokumente kommen nicht mehr per E-Mail an."),
    ("Telefon klingelt nicht", "Telefonie", "Eingehende Anrufe werden nicht mehr auf die Tischtelefone geleitet."),
    ("Speicherplatz auf C: knapp", "Server", "Monitoring meldet weniger als 10 % freien Speicher auf dem Applikationsserver."),
    ("Mitarbeiter-Austritt", "Benutzerverwaltung", "Ein Mitarbeiter verlässt das Unternehmen per Monatsende. Konto deaktivieren und Daten sichern."),
]
STATUS_POOL = (["neu"] * 4 + ["zugewiesen"] * 4 + ["in_bearbeitung"] * 7 + ["warten_kunde"] * 4 + ["warten_drittanbieter"] * 2 + ["geplant"] * 3
               + ["geloest"] * 6 + ["abgeschlossen"] * 8 + ["storniert"] * 2)
random.shuffle(STATUS_POOL)
tickets = []
cust_keys = list(cust)
for i in range(40):
    subj, cat, desc = TICKET_TEXTS[i % len(TICKET_TEXTS)]
    k = cust_keys[(i * 7) % len(cust_keys)]
    status = STATUS_POOL[i]
    created = datetime(2026, 12, 17, 9, 0) - timedelta(days=int(60 * (40 - i) / 40), hours=random.randint(0, 8), minutes=random.randint(0, 59))
    if status in ("neu",):
        created = datetime(2026, 12, 18, 7, 30) - timedelta(hours=random.randint(1, 40))
    elif status in ("zugewiesen", "in_bearbeitung", "warten_kunde", "warten_drittanbieter", "geplant"):
        # Offene Tickets sind überwiegend jung; einzelne ältere mit überschrittener SLA
        created = datetime(2026, 12, 18, 8, 0) - timedelta(days=random.choice([0, 1, 1, 2, 3, 4, 6, 9, 14]), hours=random.randint(0, 9), minutes=random.randint(0, 59))
    assignee = None if status == "neu" else random.choice(["sam.keller", "robin.frei", "robin.frei", "laura.meier"])
    prio = random.choices(["tief", "normal", "hoch", "kritisch"], weights=[2, 6, 3, 1])[0]
    contact = random.choice(contacts[k])[0]
    portal_idx = {pk: ci for pk, ci, _ in PORTAL}
    if k in portal_idx and i % 2 == 0:
        contact = contacts[k][portal_idx[k]][0]
    tid = uid(f"ticket:{i}")
    number = 1001 + i
    source = random.choice(["intern", "email", "email", "portal", "telefon"])
    project = projects.get(k) if random.random() < 0.3 else None
    due = created + timedelta(hours={"kritisch": 8, "hoch": 24, "normal": 72, "tief": 168}[prio])
    if status in ("warten_kunde", "warten_drittanbieter", "geplant"):
        due = max(due, datetime(2026, 12, 18, 8, 0) + timedelta(days=random.randint(1, 6)))
    resolved = created + timedelta(hours=random.randint(2, 70)) if status in ("geloest", "abgeschlossen") else None
    first_resp = created + timedelta(minutes=random.randint(10, 200)) if status != "neu" else None
    tickets.append(dict(id=tid, k=k, status=status, assignee=assignee, created=created, number=number, subject=subj, cat=cat, project=project, prio=prio,
                        until=(resolved.date() if resolved else TODAY), resolved=resolved,
                        updated=min(datetime(2026, 12, 18, 9, 30), (resolved or created) + timedelta(hours=random.randint(1, 30)))))
    w(
        "insert into public.tickets (id, number, subject, description, customer_id, contact_id, location_id, assignee_id, category_id, priority, status, source, project_id, "
        "created_at, updated_at, due_at, first_response_at, resolved_at, closed_at, requester_email, follow_up_at, follow_up_note, rating) values ("
        f"{q(tid)}, {number}, {q(subj)}, {q(desc)}, {q(cust[k]['id'])}, {q(contact)}, {q(locations[k][0])}, {q(staff_ids[assignee] if assignee else None)}, "
        f"(select id from public.ticket_categories where name = {q(cat)}), {q(prio)}, {q(status)}, {q(source)}, {q(project)}, "
        f"{q(created)}, {q(created + timedelta(hours=random.randint(1, 30)))}, {q(due)}, {q(first_resp)}, {q(resolved)}, "
        f"{q(resolved + timedelta(days=2) if status == 'abgeschlossen' and resolved else None)}, null, "
        f"{q(datetime(2026, 12, 18, 14, 0) if status == 'warten_kunde' and i % 2 == 0 else None)}, {q('Beim Kunden nachfragen, ob das Problem weiterhin besteht.' if status == 'warten_kunde' and i % 2 == 0 else None)}, "
        f"{random.choice([4, 5, 5]) if status == 'abgeschlossen' and i % 3 == 0 else 'null'});"
    )
    # Kommunikation
    w(f"insert into public.ticket_messages (ticket_id, author_name, direction, channel, body, created_at) values ({q(tid)}, (select full_name from public.contacts where id = {q(contact)}), 'inbound', {q('email' if source == 'email' else 'portal')}, {q(desc)}, {q(created)});")
    if assignee:
        w(f"insert into public.ticket_messages (ticket_id, author_id, direction, channel, body, created_at) values ({q(tid)}, {q(staff_ids[assignee])}, 'outbound', 'email', {q('Guten Tag' + chr(10) + chr(10) + 'Vielen Dank für Ihre Meldung. Wir kümmern uns darum und melden uns, sobald wir mehr wissen.' + chr(10) + chr(10) + 'Freundliche Grüsse')}, {q(created + timedelta(minutes=45))});")
        w(f"insert into public.ticket_notes (ticket_id, author_id, body, created_at) values ({q(tid)}, {q(staff_ids[assignee])}, {q(random.choice(['Remote-Session durchgeführt, Logs gesichert.', 'Ereignisanzeige zeigt wiederholt Fehler 1001. Weitere Analyse nötig.', 'Mit Hersteller-Support Kontakt aufgenommen, Case eröffnet.', 'Lösung in der Wissensdatenbank dokumentiert.']))}, {q(created + timedelta(hours=2))});")
    if i % 4 == 0:
        for j, lbl in enumerate(["Problem reproduzieren", "Ursache analysieren", "Lösung umsetzen", "Kunde informieren"]):
            w(f"insert into public.ticket_checklist_items (ticket_id, label, is_done, sort) values ({q(tid)}, {q(lbl)}, {q(status in ('geloest', 'abgeschlossen') or j < 2)}, {j});")
    if assets[k] and i % 2 == 0:
        w(f"insert into public.ticket_assets (ticket_id, asset_id) values ({q(tid)}, {q(random.choice(assets[k])[0])}) on conflict do nothing;")
    if i % 5 == 0 and assignee:
        other = "sam.keller" if assignee != "sam.keller" else "robin.frei"
        w(f"insert into public.ticket_participants (ticket_id, user_id) values ({q(tid)}, {q(staff_ids[other])}) on conflict do nothing;")
# Endzustand ohne Trigger setzen (eingehende Nachrichten öffnen Tickets sonst automatisch wieder)
w("alter table public.tickets disable trigger user;")
for t in tickets:
    w(f"update public.tickets set status = {q(t['status'])}, updated_at = {q(t['updated'])}, resolved_at = {q(t['resolved'])}, "
      f"closed_at = {q(t['resolved'] + timedelta(days=2) if t['status'] == 'abgeschlossen' and t['resolved'] else None)} where id = {q(t['id'])};")
w("alter table public.tickets enable trigger user;")
w("select setval('public.ticket_number_seq', 1040);")

# ---------------------------------------------------------------- Zeiteinträge (mehrere Monate)
ACTIVITIES = {
    "IT-Support": ["Benutzer-Support per Fernwartung", "Druckerproblem analysiert und behoben", "Outlook-Profil neu erstellt", "Telefonischer Support", "Passwort zurückgesetzt und MFA neu registriert", "Arbeitsplatz eingerichtet"],
    "Engineering": ["Firewall-Regeln angepasst", "Server-Updates installiert", "Backup-Job analysiert", "VLAN-Konfiguration angepasst", "Virtuelle Maschine erweitert", "Zertifikat erneuert"],
    "Projektleitung": ["Projektbesprechung mit Kunde", "Planung und Koordination", "Statusbericht erstellt"],
}
entries = 0
d = date(2026, 8, 3)
while d <= TODAY:
    if d.weekday() < 5:
        for key in ["sam.keller", "robin.frei", "laura.meier", "daniel.wyss", "tim.zuercher"]:
            per_day = {"daniel.wyss": 2, "laura.meier": 3}.get(key, 4)
            for _ in range(random.randint(per_day - 1, per_day)):
                cat = random.choices(["IT-Support", "Engineering", "Projektleitung"], weights=[6, 4, 1 if key not in ("laura.meier", "daniel.wyss") else 4])[0]
                k = random.choice(cust_keys)
                internal = random.random() < 0.1
                if internal:
                    cid = "(select id from public.customers where is_internal)"
                    billable = False
                    ticket = None
                    project = None
                    act = random.choice(["Interne Weiterbildung", "Dokumentation Wissensdatenbank", "Teammeeting", "Lagerbewirtschaftung"])
                else:
                    cid = q(cust[k]["id"])
                    billable = random.random() > 0.12
                    cand = [t for t in tickets if t["k"] == k and t["created"].date() <= d <= t["until"] and (d - t["created"].date()).days <= 7 and t["status"] != "neu"]
                    ticket = random.choice(cand)["id"] if cand and random.random() < 0.45 else None
                    project = projects.get(k) if (not ticket and random.random() < 0.5) else None
                    act = random.choice(ACTIVITIES[cat])
                start_h = random.choice([8, 9, 10, 13, 14, 15])
                dur = random.choice([15, 15, 30, 30, 45, 60, 60, 90, 120])
                start = f"{start_h:02d}:{random.choice(['00', '15', '30'])}"
                travel = random.choice([0, 0, 0, 30, 45]) if not internal else 0
                loc = "intern" if internal else ("vor_ort" if travel else "remote")
                exp = random.choice([0, 0, 0, 0, 12.50, 24.00]) if travel else 0
                w(
                    "insert into public.time_entries (user_id, customer_id, ticket_id, project_id, entry_date, start_time, duration_minutes, activity, service_category_id, work_location, billable, travel_minutes, expenses_chf, expenses_note, created_at) values ("
                    f"{q(staff_ids[key])}, {cid}, {q(ticket)}, {q(project)}, {q(d)}, {q(start)}, {dur}, {q(act)}, (select id from public.service_categories where name = {q(cat)}), "
                    f"{q(loc)}, {q(billable)}, {travel}, {exp}, {q('Parkgebühren' if exp else None)}, {q(datetime.combine(d, datetime.min.time()) + timedelta(hours=18))});"
                )
                entries += 1
    d += timedelta(days=1)

# ---------------------------------------------------------------- Dokumentationen (30) und Wissen (20)
def doc(*blocks):
    return {"type": "doc", "content": list(blocks)}


def h(t, level=2):
    return {"type": "heading", "attrs": {"level": level}, "content": [{"type": "text", "text": t}]}


def p(t):
    return {"type": "paragraph", "content": [{"type": "text", "text": t}]}


def ul(*items):
    return {"type": "bulletList", "content": [{"type": "listItem", "content": [p(i)]} for i in items]}


def tasks_(*items):
    return {"type": "taskList", "content": [{"type": "taskItem", "attrs": {"checked": c}, "content": [p(t)]} for t, c in items]}


def table(rows):
    def cell(t, head=False):
        return {"type": "tableHeader" if head else "tableCell", "content": [p(t) if t else {"type": "paragraph"}]}
    return {"type": "table", "content": [{"type": "tableRow", "content": [cell(c, i == 0) for c in r]} for i, r in enumerate(rows)]}


def code(t):
    return {"type": "codeBlock", "attrs": {"language": "powershell"}, "content": [{"type": "text", "text": t}]}


def text_of(node):
    if isinstance(node, dict):
        s = node.get("text", "")
        return (s + " " + " ".join(text_of(c) for c in node.get("content", []))).strip()
    return ""


def insert_doc(did, space, ck, folder_sql, title, content, tags, author, shared=False, status="aktuell", updated_days=10):
    w(
        "insert into public.documents (id, space, customer_id, folder_id, title, content, content_text, tags, status, shared_with_customer, created_by, updated_by, created_at, updated_at) values ("
        f"{q(did)}, {q(space)}, {('(select id from public.customers where is_internal)' if ck == 'intern' else q(cust[ck]['id'])) if ck else 'null'}, {folder_sql}, {q(title)}, {q(content)}, {q(text_of(content))}, {arr(tags)}, {q(status)}, {q(shared)}, "
        f"{q(staff_ids[author])}, {q(staff_ids[author])}, now() - interval '{updated_days + 30} days', now() - interval '{updated_days} days');"
    )


def folder_of(ck, name):
    return f"(select id from public.doc_folders where customer_id = {q(cust[ck]['id'])} and name = {q(name)} limit 1)"


DOCS = [
    ("Netzwerkplan", "Netzwerkplan", ["netzwerk", "plan"], lambda c, sub: doc(h("Übersicht"), p(f"Das Netzwerk von {c['name']} ist in mehrere VLANs segmentiert. Die Firewall bildet das zentrale Gateway."),
        table([["VLAN", "Name", "Subnetz", "Zweck"], ["1", "Management", f"{sub}.0/24", "Netzwerkgeräte"], ["10", "Server", "10.10.10.0/24", "Server und Speicher"], ["20", "Clients", "10.10.20.0/24", "Arbeitsplätze"], ["30", "Gäste", "10.10.30.0/24", "Gäste-WLAN, isoliert"]]),
        h("Uplink"), p("Glasfaseranschluss 1 Gbit/s, statische IP beim Provider hinterlegt."))),
    ("Firewall", "Firewall-Dokumentation", ["firewall", "sicherheit", "vpn"], lambda c, sub: doc(h("Gerät"), table([["Eigenschaft", "Wert"], ["Management-IP", f"{sub}.1"], ["Firmware", "FortiOS 7.4.5"], ["Zugangsdaten", "Siehe Passwortmanager, Eintrag «Firewall " + c['name'] + "»"]]),
        h("Regeln"), ul("Ausgehend: HTTP/HTTPS, DNS über Firewall", "Eingehend: nur VPN (SSL-VPN, Port 10443)", "Gäste-VLAN: nur Internet, kein Zugriff auf interne Netze"),
        h("Firmware-Update"), tasks_(("Konfiguration sichern", True), ("Release Notes prüfen", True), ("Update im Wartungsfenster einspielen", False)))),
    ("Serverübersicht", "Serverübersicht", ["server", "virtualisierung"], lambda c, sub: doc(h("Physische Server"), table([["Name", "Rolle", "IP"], ["SRV01", "Hypervisor", f"{sub}.10"]]),
        h("Virtuelle Maschinen"), table([["Name", "Rolle", "Betriebssystem"], ["DC01", "Domänencontroller", "Windows Server 2022"], ["FS01", "Fileserver", "Windows Server 2022"], ["APP01", "Applikationen", "Windows Server 2022"]]),
        h("Prüfung Speicherplatz"), code("Get-Volume | Where-Object DriveLetter | Select DriveLetter, SizeRemaining, Size"))),
    ("Backup-Konzept", "Backup-Konzept", ["backup", "acronis"], lambda c, sub: doc(h("Sicherungsumfang"), ul("Alle virtuellen Maschinen (Image)", "Microsoft 365 Postfächer und OneDrive", "Konfiguration der Netzwerkgeräte"),
        h("Aufbewahrung"), table([["Typ", "Häufigkeit", "Aufbewahrung"], ["Täglich", "22:00", "14 Tage"], ["Wöchentlich", "Sonntag", "8 Wochen"], ["Monatlich", "1. Sonntag", "12 Monate"]]),
        h("Wiederherstellung"), p("Wiederherstellungstests werden quartalsweise durchgeführt und im Wartungsticket protokolliert."))),
    ("Microsoft 365", "Microsoft-365-Tenant", ["microsoft 365", "entra", "exchange"], lambda c, sub: doc(h("Tenant"), table([["Eigenschaft", "Wert"], ["Primäre Domäne", c['dom']], ["Lizenzmodell", "Microsoft 365 Business Premium"], ["Admin-Konten", "Siehe Passwortmanager"]]),
        h("Sicherheit"), ul("MFA für alle Benutzer erzwungen (Conditional Access)", "Legacy-Authentifizierung blockiert", "Externe Weiterleitungen deaktiviert"))),
    ("Notfallkonzept", "Notfallkonzept", ["notfall", "sicherheit"], lambda c, sub: doc(h("Alarmierung"), p("Im Notfall Arca-IT Support unter 031 829 80 80 kontaktieren (24/7 bei Premium-Vertrag)."),
        h("Wiederanlauf"), tasks_(("Firewall und Internet prüfen", False), ("Domänencontroller starten", False), ("Fileserver starten", False), ("Applikationen testen", False)))),
]
doc_ids = {k: [] for k in cust}
dcount = 0
for idx, k in enumerate(cust_keys):
    c = cust[k]
    sub = f"192.168.{10 + idx}"
    picks = DOCS[:3] + [DOCS[3 + (idx % 3)]]  # 4 Dokumente pro Kunde -> 40? begrenzen auf 30
    if idx >= 5:
        picks = picks[:2]
    for j, (folder, title, tags, fn) in enumerate(picks):
        did = uid(f"doc:{k}:{j}")
        doc_ids[k].append((did, title))
        st = "aktuell" if random.random() > 0.15 else "entwurf"
        insert_doc(did, "customer", k, folder_of(k, folder), f"{title} {c['short']}", fn(c, sub), tags, random.choice(TECHS[:3]),
                   shared=(title == "Notfallkonzept" or (k == "alpenblick" and j == 0)), status=st, updated_days=random.choice([5, 20, 60, 200, 420]))
        dcount += 1
        # Vollständigkeit verknüpfen
        w(f"update public.doc_requirements set document_id = {q(did)} where customer_id = {q(c['id'])} and label = {q(title if title != 'Microsoft-365-Tenant' else 'Microsoft 365')} and document_id is null;")
        w(f"update public.doc_requirements set document_id = {q(did)} where customer_id = {q(c['id'])} and label = 'Firewall' and {q(title)} = 'Firewall-Dokumentation' and document_id is null;")
        if j == 0 and assets[k]:
            w(f"insert into public.document_links (document_id, target_type, target_id) values ({q(did)}, 'asset', {q(assets[k][0][0])});")
        if title == "Firewall-Dokumentation":
            fw = [a for a in assets[k] if a[2] == "firewall"]
            if fw:
                w(f"insert into public.document_links (document_id, target_type, target_id) values ({q(did)}, 'asset', {q(fw[0][0])}) on conflict do nothing;")
w("update public.doc_requirements r set document_id = null where false;")
# Ansprechpartner-Anforderung: wird über Kundenstamm erfüllt
for k in cust_keys[:6]:
    did = uid(f"doc:{k}:contacts")
    insert_doc(did, "customer", k, folder_of(k, "Ansprechpartner"), "Ansprechpartner und Zuständigkeiten", doc(h("Interne Ansprechpartner"), p("Die aktuellen Kontakte sind im Kundenstamm gepflegt. Eskalationen gehen an die Geschäftsleitung."), h("Externe Dienstleister"), ul("Provider: Glasfaser-Anbieter (Störungsnummer im Vertrag)", "Telefonie: Hosted PBX")), ["kontakte"], "laura.meier", updated_days=15)
    w(f"update public.doc_requirements set document_id = {q(did)} where customer_id = {q(cust[k]['id'])} and label = 'Ansprechpartner';")
    dcount += 1
assert dcount >= 30, dcount
# Interne Dokumentation
for j, (t, folder) in enumerate([("Onboarding neuer Mitarbeitender", "Interne Prozesse"), ("Pikettdienst und Eskalation", "Interne Prozesse"), ("Lager und Ersatzgeräte", "Infrastruktur Arca-IT")]):
    w(
        "insert into public.documents (space, customer_id, folder_id, title, content, content_text, tags, created_by, updated_by) values ('customer', (select id from public.customers where is_internal), "
        f"(select id from public.doc_folders where customer_id = (select id from public.customers where is_internal) and name = {q(folder)}), {q(t)}, {q(doc(h('Zweck'), p('Interne Richtlinie der Arca-IT AG.'), h('Ablauf'), tasks_(('Schritt 1 erledigen', False), ('Schritt 2 erledigen', False))))}, {q('Interne Richtlinie der Arca-IT AG. Ablauf')}, {arr(['intern'])}, {q(staff_ids['laura.meier'])}, {q(staff_ids['laura.meier'])});"
    )

KB = [
    ("Microsoft 365", "Microsoft 365 Tenant einrichten", ["microsoft 365", "tenant"], True),
    ("Microsoft 365", "Benutzer erstellen und deaktivieren", ["benutzer", "entra"], False),
    ("Microsoft 365", "Intune: Windows-Geräte registrieren", ["intune", "autopilot"], False),
    ("Microsoft 365", "MFA für Benutzer zurücksetzen", ["mfa", "sicherheit"], True),
    ("Netzwerk und Firewall", "FortiGate Grundkonfiguration", ["fortigate", "firewall"], False),
    ("Netzwerk und Firewall", "FortiGate SSL-VPN einrichten", ["fortigate", "vpn"], False),
    ("Netzwerk und Firewall", "UniFi-Netzwerk einrichten", ["unifi", "wlan"], False),
    ("Netzwerk und Firewall", "Gäste-WLAN mit Captive Portal", ["unifi", "gäste"], False),
    ("Backup", "Acronis Backup konfigurieren", ["acronis", "backup"], False),
    ("Backup", "Wiederherstellungstest durchführen", ["backup", "test"], False),
    ("Server und Virtualisierung", "Windows Server installieren", ["windows server"], False),
    ("Server und Virtualisierung", "Domänencontroller hinzufügen", ["active directory"], False),
    ("Telefonie", "Teams-Telefonie einrichten", ["teams", "telefonie"], False),
    ("Arbeitsplatz", "Arbeitsplatz vorbereiten", ["arbeitsplatz", "checkliste"], False),
    ("Arbeitsplatz", "Outlook-Profil neu erstellen", ["outlook"], True),
    ("Prozesse", "Kunden-Onboarding", ["prozess", "onboarding"], False),
    ("Prozesse", "Kunden-Offboarding", ["prozess", "offboarding"], False),
    ("Bekannte Fehler", "Outlook fragt wiederholt nach Kennwort", ["outlook", "fehler"], True),
    ("Bekannte Fehler", "Drucker nach Windows-Update offline", ["drucker", "fehler"], False),
    ("Prozesse", "Interne Prozesse: Ticketbearbeitung", ["prozess", "tickets"], False),
]
kb_ids = []
for j, (folder, title, tags, shared) in enumerate(KB):
    did = uid(f"kb:{j}")
    kb_ids.append(did)
    content = doc(h("Ziel"), p(f"Diese Anleitung beschreibt: {title}."), h("Voraussetzungen"), ul("Administratorrechte", "Zugangsdaten aus dem Passwortmanager"),
                  h("Vorgehen"), {"type": "orderedList", "content": [{"type": "listItem", "content": [p(s)]} for s in ["Ausgangslage prüfen und dokumentieren", "Konfiguration gemäss Standard der Arca-IT vornehmen", "Funktion testen", "Dokumentation beim Kunden aktualisieren"]]},
                  h("Hinweise"), p("Bei Abweichungen vom Standard Rücksprache mit dem Teamleiter halten."))
    w(
        "insert into public.documents (id, space, folder_id, title, content, content_text, tags, shared_with_customer, created_by, updated_by, created_at, updated_at) values ("
        f"{q(did)}, 'kb', (select id from public.doc_folders where space = 'kb' and name = {q(folder)}), {q(title)}, {q(content)}, {q(text_of(content))}, {arr(tags)}, {q(shared)}, "
        f"{q(staff_ids[random.choice(TECHS)])}, {q(staff_ids[random.choice(TECHS)])}, now() - interval '{90 + j} days', now() - interval '{j * 3} days');"
    )
# Wissensartikel in Kundendokumentation verlinken (ohne Duplikat)
w(f"insert into public.folder_kb_links (folder_id, document_id) values ({folder_of('alpenblick', '09 Anleitungen')}, {q(kb_ids[17])});")
w(f"insert into public.folder_kb_links (folder_id, document_id) values ({folder_of('nova', '09 Anleitungen')}, {q(kb_ids[14])});")
w(f"insert into public.folder_kb_links (folder_id, document_id) values ({folder_of('nova', '09 Anleitungen')}, {q(kb_ids[3])});")
# Ticket mit Wissensartikel verknüpfen
w(f"insert into public.document_links (document_id, target_type, target_id) values ({q(kb_ids[17])}, 'ticket', {q(tickets[0]['id'])});")

# ---------------------------------------------------------------- Wartungen (15)
MAINT = [
    ("Backup-Kontrolle", "taeglich", 1, ["Backup-Status prüfen", "Fehler analysieren", "Ergebnis dokumentieren"]),
    ("Server-Patching", "monatlich", 1, ["Snapshots erstellen", "Updates installieren", "Neustart und Dienste prüfen"]),
    ("Firewall-Überprüfung", "monatlich", 1, ["Firmware-Stand prüfen", "Logs auf Auffälligkeiten prüfen", "Regeln überprüfen"]),
    ("Microsoft 365 Security Review", "quartalsweise", 1, ["Secure Score prüfen", "Admin-Konten prüfen", "Anmeldeprotokolle prüfen"]),
    ("Wiederherstellungstest", "quartalsweise", 1, ["Datei wiederherstellen", "VM testweise starten", "Protokoll erstellen"]),
    ("Dokumentationsüberprüfung", "halbjaehrlich", 1, ["Netzwerkplan prüfen", "Kontakte prüfen", "Notfallkonzept prüfen"]),
    ("Lizenzüberprüfung", "jaehrlich", 1, ["Lizenzbestand abgleichen", "Ungenutzte Lizenzen kündigen"]),
]
mcount = 0
for i in range(15):
    title, unit, cnt, checklist = MAINT[i % len(MAINT)]
    k = cust_keys[(i * 3) % len(cust_keys)]
    nd = {"taeglich": TODAY + timedelta(days=1), "monatlich": date(2026, 12, 21 + (i % 5)), "quartalsweise": date(2027, 1, 15), "halbjaehrlich": date(2027, 2, 1), "jaehrlich": date(2027, 3, 1)}[unit]
    if i == 1:
        nd = TODAY  # wird heute fällig -> Ticket beim ersten Lauf
    w(
        "insert into public.maintenance_plans (id, customer_id, title, description, interval_unit, interval_count, next_due, lead_days, assignee_id, category_id, priority, checklist, asset_ids) values ("
        f"{q(uid(f'maint:{i}'))}, {q(cust[k]['id'])}, {q(title)}, {q(title + ' gemäss Wartungsvertrag.')}, {q(unit)}, {cnt}, {q(nd)}, {0 if unit == 'taeglich' else 3}, "
        f"{q(staff_ids[random.choice(['sam.keller', 'robin.frei'])])}, (select id from public.ticket_categories where name = 'Wartung'), 'normal', "
        f"{q([{'label': x} for x in checklist])}, {arr([a[0] for a in assets[k] if a[2] in ('server', 'firewall', 'nas')][:2]).replace('text[]', 'uuid[]')});"
    )
    mcount += 1

# ---------------------------------------------------------------- Verträge (10) und Lizenzen
CONTRACTS = [
    ("alpenblick", "support", "Supportvertrag Premium", "Arca-IT AG", -400, 330, 90, True, 12, 6, 890, 0, "monatlich"),
    ("sonnental", "support", "Supportvertrag Premium", "Arca-IT AG", -300, 65, 90, True, 12, 4, 650, 0, "monatlich"),
    ("seeberg", "wartung", "Wartungsvertrag Server und Netzwerk", "Arca-IT AG", -500, 230, 90, True, 12, 10, 1200, 0, "monatlich"),
    ("nova", "microsoft365", "Microsoft 365 Business Premium", "Microsoft (via Pax8)", -200, 165, 30, True, 12, None, 22.40 * 12, 19.80 * 12, "jaehrlich"),
    ("helvetia", "internet", "Glasfaser 1 Gbit/s Business", "Fiber Net AG", -700, 25, 60, True, 12, None, 189, 189, "monatlich"),
    ("graf", "telefonie", "Hosted PBX 12 Benutzer", "Phone Cloud GmbH", -100, 265, 90, True, 12, None, 168, 132, "monatlich"),
    ("rahmen", "hosting", "Webhosting und Domains", "Swiss Hosting AG", -360, 5, 30, True, 12, None, 480, 300, "jaehrlich"),
    ("helvetia", "leasing", "Leasing Server PowerEdge", "Leasing Partner AG", -800, 295, 180, False, None, None, 310, 280, "monatlich"),
    ("lorraine", "garantie", "Garantieerweiterung Praxisserver", "Dell Schweiz", -900, 195, 0, False, None, None, 890, 690, "einmalig"),
    ("aarberg", "software", "Kassensoftware Wartung", "Gastro Software AG", -250, 115, 90, True, 12, None, 1440, 1440, "jaehrlich"),
]
for i, (k, typ, title, prov, s, e, notice, auto, ren, hrs, price, cost, interval) in enumerate(CONTRACTS):
    cid = uid(f"contract:{i}")
    w(
        "insert into public.contracts (id, customer_id, type, title, provider, reference, start_date, end_date, notice_period_days, auto_renew, renewal_months, included_hours_per_month, responsible_id, status) values ("
        f"{q(cid)}, {q(cust[k]['id'])}, {q(typ)}, {q(title)}, {q(prov)}, {q('V-' + str(2024000 + i * 37))}, {q(TODAY + timedelta(days=s))}, {q(TODAY + timedelta(days=e))}, {notice}, {q(auto)}, "
        f"{ren if ren else 'null'}, {hrs if hrs else 'null'}, {q(staff_ids[random.choice(['daniel.wyss', 'laura.meier'])])}, 'aktiv');"
    )
    w(f"insert into public.contract_financials (contract_id, cost_chf, price_chf, billing_interval) values ({q(cid)}, {cost}, {price}, {q(interval)});")
LIC = [("nova", "Microsoft 365 Business Premium", "Microsoft", 14, 13, 22.40, 19.80), ("alpenblick", "Microsoft 365 Business Standard", "Microsoft", 28, 26, 13.70, 11.90),
       ("sonnental", "Microsoft 365 Business Premium", "Microsoft", 9, 9, 22.40, 19.80), ("helvetia", "Windows Server 2025 Standard (16 Core)", "Microsoft", 1, 1, None, None),
       ("seeberg", "Acronis Cyber Protect Cloud", "Acronis", 12, 11, 9.50, 6.80), ("graf", "Adobe Acrobat Pro", "Adobe", 6, 6, 24.90, 19.90),
       ("velohuber", "Microsoft 365 Business Basic", "Microsoft", 5, 4, 6.50, 5.60), ("rahmen", "Autodesk AutoCAD", "Autodesk", 4, 4, 210, 185)]
for i, (k, prod, vendor, qty, assigned, price, cost) in enumerate(LIC):
    lid = uid(f"lic:{i}")
    w(
        "insert into public.licenses (id, customer_id, product, vendor, license_type, quantity, assigned, start_date, renewal_date) values ("
        f"{q(lid)}, {q(cust[k]['id'])}, {q(prod)}, {q(vendor)}, {q('kauf' if 'Server' in prod else 'abo')}, {qty}, {assigned}, {q(TODAY - timedelta(days=200))}, {q(TODAY + timedelta(days=12 + i * 30))});"
    )
    if price:
        w(f"insert into public.license_financials (license_id, unit_cost_chf, unit_price_chf, billing_interval) values ({q(lid)}, {cost}, {price}, 'monatlich');")

# ---------------------------------------------------------------- Kalender, Benachrichtigungen
for i in range(8):
    k = cust_keys[i]
    start = datetime(2026, 12, 18 + (i % 7), 9 + (i % 3) * 2, 0)
    w(f"insert into public.calendar_events (title, starts_at, ends_at, customer_id, user_id, location) values ({q('Einsatz vor Ort ' + cust[k]['name'])}, {q(start)}, {q(start + timedelta(hours=2))}, {q(cust[k]['id'])}, {q(staff_ids[TECHS[i % 3]])}, {q(cust[k]['city'])});")

# ---------------------------------------------------------------- Verrechnung: September/Oktober verbucht, November freigegeben
w("select set_config('request.jwt.claims', " + q(json.dumps({"sub": staff_ids['nadia.rossi'], "role": "authenticated"})) + ", true);")
for k in ["alpenblick", "nova", "sonnental", "helvetia", "seeberg", "graf"]:
    for (a, b, st) in [("2026-09-01", "2026-09-30", "verrechnet"), ("2026-10-01", "2026-10-31", "verrechnet"), ("2026-11-01", "2026-11-30", "freigegeben")]:
        w("do $$ declare i uuid; begin "
          f"i := public.billing_create_draft({q(cust[k]['id'])}, {q(a)}, {q(b)}, 'ticket', true); "
          "perform public.billing_set_status(i, 'freigegeben'); "
          + ("perform public.billing_set_status(i, 'verrechnet'); " if st == "verrechnet" else "")
          + (f"perform public.billing_release(i, true, false); " if k == "alpenblick" else "")
          + "end $$;")
w("select set_config('request.jwt.claims', '', true);")

# Erste Wartungsläufe und Erinnerungen erzeugen
w("select public.generate_maintenance_tickets(null);")
w("select public.generate_reminders();")
w("commit;")

Path(__file__).resolve().parent.parent.joinpath("supabase", "seed.sql").write_text("\n".join(out) + "\n", encoding="utf-8")
print(f"seed.sql: {len(out)} Zeilen, {entries} Zeiteinträge, {dcount} Kundendokumente, {len(KB)} Wissensartikel, {mcount} Wartungen")
