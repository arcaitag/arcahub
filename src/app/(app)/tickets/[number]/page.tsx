import Link from "next/link";
import { notFound } from "next/navigation";
import { KeyRound, Phone, Mail, MapPin, Star, Archive } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getTicketDetail } from "@/lib/data/tickets";
import { getShellData } from "@/lib/data/shell";
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/misc";
import { StatusBadge, PriorityLabel } from "@/components/tickets/badges";
import { TicketProperties } from "@/components/tickets/detail/properties";
import { Conversation } from "@/components/tickets/detail/conversation";
import { AssetsPanel, Checklist, DocsPanel, FilesPanel, Section, TicketTime } from "@/components/tickets/detail/panels";
import { TicketHeaderActions } from "@/components/tickets/detail/header-actions";
import { SubtasksClient } from "@/components/tickets/detail/subtasks-client";
import { fmtDateTime } from "@/lib/format";

export async function generateMetadata({ params }: { params: Promise<{ number: string }> }) {
  return { title: `ARCA-${(await params).number}` };
}

export default async function TicketPage({ params }: { params: Promise<{ number: string }> }) {
  const s = await requireStaff("tickets.view");
  const n = Number((await params).number.replace(/^arca-?/i, ""));
  if (!Number.isInteger(n) || n <= 0) notFound();
  const [d, shell] = await Promise.all([getTicketDetail(n), getShellData(s.id)]);
  if (!d) notFound();
  const t = d.ticket;
  const canEdit = s.permissions.has("tickets.edit");
  const hasEmail = !!(t.contacts?.email || t.requester_email);

  return (
    <>
      <PageHeader
        crumbs={[{ href: "/tickets", label: "Tickets" }, { href: `/kunden/${t.customers.id}`, label: t.customers.name }, { label: `ARCA-${t.number}` }]}
        title={
          <span className="flex items-baseline gap-2">
            <span className="tabular text-subtle">ARCA-{t.number}</span>
            <span className="truncate">{t.subject}</span>
          </span>
        }
        meta={
          <>
            <StatusBadge status={t.status} />
            <PriorityLabel priority={t.priority} />
            {t.parent && (
              <Link href={`/tickets/${t.parent.number}`} className="text-xs text-subtle hover:text-brand">
                Unteraufgabe von ARCA-{t.parent.number}
              </Link>
            )}
            {t.archived_at && (
              <span className="inline-flex items-center gap-1 text-xs text-subtle">
                <Archive className="size-3" /> archiviert
              </span>
            )}
          </>
        }
        actions={
          <TicketHeaderActions
            t={{ id: t.id, number: t.number, subject: t.subject, customer_id: t.customer_id, assignee_id: t.assignee_id, archived_at: t.archived_at, project_id: t.project_id }}
            canEdit={canEdit}
            canArchive={s.permissions.has("tickets.archive")}
            canKb={s.permissions.has("kb.edit")}
            meId={s.id}
            timerRunningHere={shell.timer?.ticket_id === t.id}
          />
        }
      />

      {t.merged && (
        <Notice tone="blue" className="mb-4">
          Dieses Ticket wurde in{" "}
          <Link href={`/tickets/${t.merged.number}`} className="font-medium underline">
            ARCA-{t.merged.number}
          </Link>{" "}
          zusammengeführt.
        </Notice>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <Card className="p-5">
            <h2 className="mb-2 text-sm font-semibold">Beschreibung</h2>
            {t.description ? <p className="whitespace-pre-wrap break-words text-sm leading-6 text-fg">{t.description}</p> : <p className="text-sm text-subtle">Keine Beschreibung</p>}
            {t.rating && (
              <div className="mt-4 flex items-center gap-2 rounded-md bg-surface-2 px-3 py-2 text-sm">
                <span className="flex">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Star key={i} className={i <= t.rating! ? "size-4 fill-[var(--tone-amber-dot)] text-[var(--tone-amber-dot)]" : "size-4 text-border-strong"} />
                  ))}
                </span>
                <span className="text-muted">Kundenbewertung{t.rating_comment ? `: «${t.rating_comment}»` : ""}</span>
              </div>
            )}
          </Card>
          <Conversation
            ticketId={t.id}
            messages={d.messages}
            notes={d.notes}
            events={d.events}
            staff={d.staff}
            templates={d.templates}
            canEdit={canEdit}
            hasEmailTarget={hasEmail}
            contactName={t.contacts?.full_name ?? null}
            meId={s.id}
          />
          <Checklist ticketId={t.id} items={d.checklist} canEdit={canEdit} />
          {s.permissions.has("time.own") && <TicketTime entries={d.time} staff={d.staff} meId={s.id} canEditOthers={s.permissions.has("time.others.edit")} ticketId={t.id} customerId={t.customer_id} />}
        </div>

        <aside className="space-y-5">
          <Card>
            <TicketProperties
              canEdit={canEdit}
              t={{
                id: t.id, status: t.status, priority: t.priority, assignee_id: t.assignee_id, category_id: t.category_id, contact_id: t.contact_id, location_id: t.location_id,
                project_id: t.project_id, customer_id: t.customer_id, follow_up_at: t.follow_up_at, follow_up_note: t.follow_up_note, scheduled_at: t.scheduled_at, source: t.source,
                due_at: t.due_at, response_due_at: t.response_due_at, first_response_at: t.first_response_at, created_at: t.created_at, customer_name: t.customers.name, sla_name: t.sla_policies?.name ?? null,
              }}
            />
          </Card>
          <Card>
            <Section title="Kontakt">
              <div className="space-y-1.5 text-sm">
                <Link href={`/kunden/${t.customers.id}`} className="block font-medium hover:text-brand">
                  {t.customers.name} <span className="font-normal text-subtle">{t.customers.number}</span>
                </Link>
                {t.contacts && <p>{t.contacts.full_name}</p>}
                {t.contacts?.email && (
                  <a href={`mailto:${t.contacts.email}`} className="flex items-center gap-2 text-muted hover:text-fg">
                    <Mail className="size-3.5" /> {t.contacts.email}
                  </a>
                )}
                {!t.contacts && t.requester_email && (
                  <p className="flex items-center gap-2 text-muted">
                    <Mail className="size-3.5" /> {t.requester_email}
                  </p>
                )}
                {(t.contacts?.phone || t.contacts?.mobile || t.customers.phone) && (
                  <a href={`tel:${t.contacts?.phone ?? t.contacts?.mobile ?? t.customers.phone}`} className="flex items-center gap-2 text-muted hover:text-fg">
                    <Phone className="size-3.5" /> {t.contacts?.phone ?? t.contacts?.mobile ?? t.customers.phone}
                  </a>
                )}
                {t.locations && (
                  <p className="flex items-center gap-2 text-muted">
                    <MapPin className="size-3.5" /> {t.locations.name}
                    {t.locations.city ? `, ${t.locations.city}` : ""}
                  </p>
                )}
                {t.customers.password_manager_ref && (
                  <p className="flex items-start gap-2 text-muted">
                    <KeyRound className="mt-0.5 size-3.5 shrink-0" />
                    <span>
                      Zugangsdaten im Passwortmanager: <span className="text-fg">{t.customers.password_manager_ref}</span>
                    </span>
                  </p>
                )}
              </div>
            </Section>
          </Card>
          <Card>
            <AssetsPanel ticketId={t.id} customerId={t.customer_id} assets={d.assets} canEdit={canEdit} />
            <DocsPanel ticketId={t.id} customerId={t.customer_id} docs={d.docs} canEdit={canEdit} />
            <FilesPanel ticketId={t.id} files={d.files} canEdit={canEdit} meId={s.id} />
            <SubtasksClient ticket={{ id: t.id, customer_id: t.customer_id, project_id: t.project_id }} subtasks={d.subtasks} canEdit={canEdit} />
          </Card>
          <p className="px-1 text-xs text-subtle">Zuletzt geändert {fmtDateTime(t.updated_at)}</p>
        </aside>
      </div>
    </>
  );
}
