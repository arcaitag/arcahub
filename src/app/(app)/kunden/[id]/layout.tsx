import { notFound } from "next/navigation";
import { Globe, Mail, MapPin, Phone } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getCustomer } from "@/lib/data/customers";
import { PageHeader } from "@/components/app/page-header";
import { NavTabs } from "@/components/app/nav-tabs";
import { Badge } from "@/components/ui/badge";
import { CustomerHeaderActions } from "@/components/customers/header-actions";

export default async function CustomerLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const s = await requireStaff("customers.view");
  const { id } = await params;
  const c = await getCustomer(id);
  if (!c) notFound();
  const p = s.permissions;
  const tabs = [
    { slug: "", label: "Übersicht" },
    { slug: "stammdaten", label: "Stammdaten" },
    { slug: "ansprechpartner", label: "Ansprechpartner" },
    { slug: "standorte", label: "Standorte" },
    p.has("tickets.view") && { slug: "tickets", label: "Tickets" },
    p.has("time.own") && { slug: "zeiterfassung", label: "Zeiterfassung" },
    p.has("docs.view") && { slug: "dokumentation", label: "Dokumentation" },
    p.has("assets.view") && { slug: "inventar", label: "Inventar" },
    p.has("assets.view") && { slug: "netzwerk", label: "Netzwerk" },
    { slug: "microsoft-365", label: "Microsoft 365" },
    p.has("projects.view") && { slug: "projekte", label: "Projekte" },
    (p.has("maintenance.manage") || p.has("tickets.view")) && { slug: "wartungen", label: "Wartungen" },
    p.has("contracts.view") && { slug: "vertraege", label: "Verträge" },
    p.has("contracts.view") && { slug: "lizenzen", label: "Lizenzen" },
    { slug: "dateien", label: "Dateien" },
    p.has("audit.view") && { slug: "verlauf", label: "Änderungshistorie" },
  ].filter(Boolean) as { slug: string; label: string }[];

  return (
    <>
      <PageHeader
        crumbs={[{ href: "/kunden", label: "Kunden" }, { label: c.number }]}
        title={c.name}
        meta={
          <>
            {c.is_internal && <Badge tone="brand">Arca-IT intern</Badge>}
            {c.status !== "aktiv" && <Badge tone="gray">{c.status === "interessent" ? "Interessent" : "Inaktiv"}</Badge>}
            {c.archived_at && <Badge tone="gray">Archiviert</Badge>}
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-subtle">
              {c.city && (
                <span className="flex items-center gap-1">
                  <MapPin className="size-3" /> {[c.street, [c.postal_code, c.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")}
                </span>
              )}
              {c.phone && (
                <a href={`tel:${c.phone}`} className="flex items-center gap-1 hover:text-fg">
                  <Phone className="size-3" /> {c.phone}
                </a>
              )}
              {c.email && (
                <a href={`mailto:${c.email}`} className="flex items-center gap-1 hover:text-fg">
                  <Mail className="size-3" /> {c.email}
                </a>
              )}
              {c.website && /^https?:\/\//.test(c.website) && (
                <a href={c.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:text-fg">
                  <Globe className="size-3" /> {c.website.replace(/^https?:\/\//, "")}
                </a>
              )}
            </span>
          </>
        }
        actions={<CustomerHeaderActions customerId={c.id} archived={!!c.archived_at} internal={c.is_internal} />}
      />
      <NavTabs base={`/kunden/${c.id}`} items={tabs} />
      {children}
    </>
  );
}
