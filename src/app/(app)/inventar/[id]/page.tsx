import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getAsset } from "@/lib/data/assets";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DescList } from "@/components/ui/misc";
import { StatusBadge } from "@/components/tickets/badges";
import { AssetActions } from "@/components/assets/detail-actions";
import { ASSET_CATEGORY, ASSET_STATUS, LIFECYCLE, intervalLabel } from "@/lib/labels";
import { fmtDate, fmtMinutes } from "@/lib/format";

export const metadata = { title: "Gerät" };

export default async function AssetPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff("assets.view");
  const r = await getAsset((await params).id);
  if (!r) notFound();
  const { asset: a, tickets, docs, children, plans, files, minutes } = r;
  const p = s.permissions;
  const today = new Date().toISOString().slice(0, 10);
  const warrantyDays = a.warranty_until ? Math.round((new Date(a.warranty_until).getTime() - Date.now()) / 864e5) : null;
  const dash = (v: unknown) => (v === null || v === undefined || v === "" ? "–" : String(v));
  const openTickets = tickets.filter((t) => !["geloest", "abgeschlossen", "storniert"].includes(t.status));

  return (
    <>
      <PageHeader
        crumbs={[{ href: "/inventar", label: "Inventar" }, ...(a.customers ? [{ href: `/kunden/${a.customers.id}/inventar`, label: a.customers.name }] : []), { label: a.inventory_number }]}
        title={a.name}
        meta={
          <>
            <Badge tone={ASSET_STATUS[a.status]?.tone} dot>{ASSET_STATUS[a.status]?.label}</Badge>
            <Badge tone="gray">{ASSET_CATEGORY[a.category]}</Badge>
            {a.lifecycle !== "aktiv" && <Badge tone={a.lifecycle === "end_of_life" ? "red" : "amber"}>{LIFECYCLE[a.lifecycle]}</Badge>}
            {a.archived_at && <Badge tone="gray">Archiviert</Badge>}
            <span className="font-mono text-xs text-subtle">{a.inventory_number}</span>
          </>
        }
        actions={
          <AssetActions
            asset={{ ...a, ram_gb: a.ram_gb, storage_gb: a.storage_gb }}
            canManage={p.has("assets.manage")}
            canTicket={p.has("tickets.edit")}
            archived={!!a.archived_at}
          />
        }
      />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title="Allgemein" />
              <CardBody>
                <DescList
                  items={[
                    { label: "Kunde", value: a.customers ? <Link href={`/kunden/${a.customers.id}`} className="hover:text-brand">{a.customers.name}</Link> : "–" },
                    { label: "Standort", value: dash(a.locations?.name) },
                    { label: "Benutzer", value: dash(a.user_name) },
                    { label: "Ansprechpartner", value: a.contacts ? `${a.contacts.first_name} ${a.contacts.last_name}` : "–" },
                    { label: "Übergeordnet", value: a.parent ? <Link href={`/inventar/${a.parent.id}`} className="hover:text-brand">{a.parent.name}</Link> : "–" },
                    { label: "Lebenszyklus", value: LIFECYCLE[a.lifecycle] },
                  ]}
                />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Hardware" />
              <CardBody>
                <DescList
                  items={[
                    { label: "Hersteller", value: dash(a.manufacturer) },
                    { label: "Modell", value: dash(a.model) },
                    { label: "Seriennummer", value: <span className="font-mono text-xs">{dash(a.serial_number)}</span> },
                    { label: "Betriebssystem", value: dash(a.operating_system) },
                    ...(a.cpu ? [{ label: "Prozessor", value: a.cpu }] : []),
                    ...(a.ram_gb || a.storage_gb ? [{ label: "RAM / Speicher", value: `${a.ram_gb ?? "–"} GB / ${a.storage_gb ?? "–"} GB` }] : []),
                  ]}
                />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Netzwerk" />
              <CardBody>
                <DescList
                  items={[
                    { label: "IP-Adresse", value: <span className="font-mono text-xs">{dash(a.ip_address)}</span> },
                    { label: "MAC-Adresse", value: <span className="font-mono text-xs">{dash(a.mac_address)}</span> },
                    { label: "VLAN", value: dash(a.vlan) },
                  ]}
                />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Beschaffung und Garantie" />
              <CardBody>
                <DescList
                  items={[
                    { label: "Kaufdatum", value: a.purchase_date ? fmtDate(a.purchase_date) : "–" },
                    {
                      label: "Garantie bis",
                      value: a.warranty_until ? (
                        <span className="flex items-center gap-2">
                          {fmtDate(a.warranty_until)}
                          {warrantyDays !== null && warrantyDays < 0 && <Badge tone="red">abgelaufen</Badge>}
                          {warrantyDays !== null && warrantyDays >= 0 && warrantyDays <= 90 && <Badge tone="amber">noch {warrantyDays} Tage</Badge>}
                        </span>
                      ) : "–",
                    },
                    { label: "Lieferant", value: dash(a.supplier) },
                  ]}
                />
              </CardBody>
            </Card>
          </div>
          {a.notes && (
            <Card>
              <CardHeader title="Notizen" />
              <CardBody><p className="whitespace-pre-wrap text-sm">{a.notes}</p></CardBody>
            </Card>
          )}
          <Card className="overflow-hidden">
            <CardHeader title="Tickets" description={`${tickets.length} verknüpft, ${openTickets.length} offen · Aufwand gesamt ${fmtMinutes(minutes)}`} />
            {tickets.length ? (
              <ul className="divide-y divide-border border-t border-border">
                {tickets.slice(0, 25).map((t) => (
                  <li key={t.id}>
                    <Link href={`/tickets/${t.number}`} className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-surface-2">
                      <span className="w-20 shrink-0 font-mono text-xs text-subtle">ARCA-{t.number}</span>
                      <span className="min-w-0 flex-1 truncate">{t.subject}</span>
                      <span className="hidden text-xs text-subtle sm:inline">{fmtDate(t.created_at)}</span>
                      <StatusBadge status={t.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="border-t border-border px-4 py-3 text-sm text-subtle">Keine Tickets mit diesem Gerät verknüpft.</p>
            )}
          </Card>
        </div>
        <div className="space-y-5">
          <Card>
            <CardHeader title="Dokumentation" />
            {docs.length ? (
              <ul className="border-t border-border py-1 text-sm">
                {docs.map((d) => <li key={d.id}><Link href={d.space === "kb" ? `/wissen/${d.id}` : `/dokumentation/${d.id}`} className="block px-4 py-1.5 hover:bg-surface-2">{d.title}</Link></li>)}
              </ul>
            ) : (
              <p className="border-t border-border px-4 py-3 text-sm text-subtle">Noch nicht verknüpft. Verknüpfen Sie das Gerät im Dokument unter «Geräte».</p>
            )}
          </Card>
          <Card>
            <CardHeader title="Wartungen" />
            {plans.length ? (
              <ul className="divide-y divide-border border-t border-border text-sm">
                {plans.map((m) => (
                  <li key={m.id} className="px-4 py-2">
                    <Link href={`/wartungen?id=${m.id}`} className="font-medium hover:text-brand">{m.title}</Link>
                    <div className="text-xs text-subtle">
                      {m.is_active ? `Nächste ${fmtDate(m.next_due)}` : "Pausiert"} · {intervalLabel(m.interval_unit, m.interval_count)}
                      {m.is_active && m.next_due < today && " · überfällig"}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="border-t border-border px-4 py-3 text-sm text-subtle">In keinem Wartungsplan enthalten.</p>
            )}
          </Card>
          {children.length > 0 && (
            <Card>
              <CardHeader title="Untergeordnete Geräte" />
              <ul className="divide-y divide-border border-t border-border text-sm">
                {children.map((c) => (
                  <li key={c.id} className="flex items-center justify-between px-4 py-2">
                    <Link href={`/inventar/${c.id}`} className="hover:text-brand">{c.name}</Link>
                    <span className="text-xs text-subtle">{ASSET_CATEGORY[c.category]}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {files.length > 0 && (
            <Card>
              <CardHeader title="Dateien" />
              <ul className="border-t border-border py-1 text-sm">
                {files.map((f) => <li key={f.id}><a href={`/api/dateien/${f.id}`} target="_blank" rel="noopener" className="block truncate px-4 py-1.5 hover:bg-surface-2">{f.file_name}</a></li>)}
              </ul>
            </Card>
          )}
          <Card>
            <CardHeader title="Verlauf" />
            <CardBody>
              <DescList items={[{ label: "Erfasst", value: fmtDate(a.created_at) }, { label: "Geändert", value: fmtDate(a.updated_at) }]} />
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
