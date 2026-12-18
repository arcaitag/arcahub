import { requireCustomer } from "@/lib/auth";
import { portalContext } from "@/lib/data/portal";
import { ArcaLogo } from "@/components/app/logo";
import { PortalNav } from "@/components/portal/nav";

export const metadata = { title: { default: "Kundenportal", template: "%s · Arca-IT Kundenportal" } };

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  await requireCustomer();
  const ctx = await portalContext();
  const items = [{ href: "/portal", label: "Übersicht" }, { href: "/portal/tickets", label: "Tickets" }, { href: "/portal/dokumente", label: "Dokumente" },
    ...(ctx?.can_view_reports ? [{ href: "/portal/rapporte", label: "Leistungsrapporte" }] : []), { href: "/portal/konto", label: "Konto" }];
  return (
    <div className="min-h-screen bg-surface-2">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:gap-4 sm:px-5">
          <ArcaLogo className="h-[18px] w-auto text-brand" />
          <span className="hidden border-l border-border pl-3 text-sm text-muted sm:inline">Kundenportal</span>
          <div className="ml-auto min-w-0 text-right text-xs leading-4">
            <p className="truncate font-medium text-fg">{ctx?.user_name}</p>
            <p className="truncate text-subtle">{ctx?.customer_name}</p>
          </div>
          <form action="/abmelden" method="post"><button className="rounded-md px-2.5 py-1.5 text-sm text-muted hover:bg-surface-3 hover:text-fg">Abmelden</button></form>
        </div>
        <div className="mx-auto max-w-6xl px-5 pb-2"><PortalNav items={items} /></div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-6">{children}</main>
      <footer className="mx-auto max-w-6xl px-5 pb-8 text-xs text-subtle">Arca-IT AG, Bern · Dringende Störungen bitte telefonisch melden.</footer>
    </div>
  );
}
