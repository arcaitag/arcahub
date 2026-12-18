"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Dialog as D } from "radix-ui";
import { Menu as MenuIcon, Search, Plus, LogOut, Moon, Sun, Monitor, Clock, Ticket, X, UserCog } from "lucide-react";
import { Sidebar, SidebarNav } from "@/components/app/sidebar";
import { CommandPalette } from "@/components/app/command-palette";
import { Notifications } from "@/components/app/notifications";
import { ShellProvider, type TimeEntryPrefill } from "@/components/app/shell-context";
import { TimerWidget } from "@/components/time/timer-widget";
import { TimeEntrySheet } from "@/components/time/time-entry-sheet";
import { ArcaLogo } from "@/components/app/logo";
import { Avatar, Kbd } from "@/components/ui/misc";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Button } from "@/components/ui/button";
import { setSidebarCollapsed, setTheme } from "@/lib/actions/shell";
import type { NavSection } from "@/lib/nav";
import type { RunningTimer } from "@/lib/data/shell";

export type ShellUser = { id: string; fullName: string; email: string; initials: string; roleName: string | null; jobTitle: string | null; theme: string };

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "Gute Nacht";
  if (h < 11) return "Guten Morgen";
  if (h < 17) return "Guten Tag";
  return "Guten Abend";
}

export function AppShell({
  children, nav, user, permissions, collapsed: initialCollapsed, timer, unread, badges, devSwitch,
}: {
  children: React.ReactNode; nav: NavSection[]; user: ShellUser; permissions: string[]; collapsed: boolean; timer: RunningTimer | null;
  unread: number; badges: Record<string, number>; devSwitch: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = React.useState(initialCollapsed);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [entryOpen, setEntryOpen] = React.useState(false);
  const [prefill, setPrefill] = React.useState<TimeEntryPrefill | null>(null);
  const perms = React.useMemo(() => new Set(permissions), [permissions]);

  React.useEffect(() => setMobileOpen(false), [pathname]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    setSidebarCollapsed(next);
  };

  const ctx = React.useMemo(
    () => ({
      userId: user.id,
      permissions: perms,
      openSearch: () => setSearchOpen(true),
      openTimeEntry: (p?: TimeEntryPrefill) => {
        setPrefill(p ?? {});
        setEntryOpen(true);
      },
    }),
    [user.id, perms],
  );

  const applyTheme = async (t: "light" | "dark" | "system") => {
    const dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dark);
    await setTheme(t);
  };

  return (
    <ShellProvider value={ctx}>
      <div className="flex min-h-dvh">
        <Sidebar sections={nav} collapsed={collapsed} onToggle={toggle} badges={badges} />

        {/* Mobile Navigation */}
        <D.Root open={mobileOpen} onOpenChange={setMobileOpen}>
          <D.Portal>
            <D.Overlay className="fixed inset-0 z-50 bg-overlay backdrop-blur-[2px] lg:hidden" />
            <D.Content className="fixed inset-y-0 left-0 z-50 flex w-[86vw] max-w-[340px] flex-col rounded-r-[28px] bg-surface shadow-pop outline-none data-[state=open]:animate-[drawer-in_220ms_cubic-bezier(0.2,0.8,0.2,1)] lg:hidden">
              <D.Title className="sr-only">Navigation</D.Title>
              <D.Description className="sr-only">Hauptnavigation</D.Description>
              <div className="flex items-center justify-between px-5 pb-2 pt-[max(1.25rem,env(safe-area-inset-top))]">
                <span className="flex items-center gap-2.5">
                  <ArcaLogo className="h-[20px] w-auto" />
                  <span className="border-l border-border-strong pl-2.5 text-[15px] font-semibold">Hub</span>
                </span>
                <D.Close className="flex size-10 items-center justify-center rounded-full bg-surface-3 text-muted active:bg-border" aria-label="Schliessen">
                  <X className="size-5" />
                </D.Close>
              </div>
              <div className="mx-4 mt-3 flex items-center gap-3 rounded-2xl bg-gradient-to-br from-[var(--brand-soft)] to-[var(--surface-3)] p-3.5">
                <Avatar initials={user.initials} className="size-11 bg-brand text-[15px] text-white ring-0" />
                <div className="min-w-0">
                  <p className="truncate text-[16px] font-semibold text-fg">{greeting()}, {user.fullName.split(" ")[0]}</p>
                  <p className="truncate text-[13px] text-muted">{user.roleName ?? user.jobTitle ?? user.email}</p>
                </div>
              </div>
              <SidebarNav sections={nav} collapsed={false} badges={badges} onNavigate={() => setMobileOpen(false)} large />
              <div className="flex gap-2 border-t border-border px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
                <Link href="/konto" onClick={() => setMobileOpen(false)} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-surface-3 text-[15px] font-medium text-fg active:bg-border">
                  <UserCog className="size-[18px]" /> Mein Konto
                </Link>
                <form action="/abmelden" method="post">
                  <button type="submit" className="flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-medium text-[var(--tone-red-fg)] active:bg-[var(--tone-red-bg)]" aria-label="Abmelden">
                    <LogOut className="size-[18px]" /> Abmelden
                  </button>
                </form>
              </div>
            </D.Content>
          </D.Portal>
        </D.Root>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-40 flex h-16 items-center gap-2 border-b border-border bg-[var(--bg)]/85 px-3 backdrop-blur-md sm:h-14 sm:px-5">
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Navigation öffnen">
              <MenuIcon />
            </Button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-10 w-full max-w-[420px] items-center gap-2 rounded-full border border-border bg-surface px-3.5 text-sm text-subtle shadow-xs transition-colors hover:border-border-strong sm:h-9"
            >
              <Search className="size-4" />
              <span className="truncate">Suchen …</span>
              <span className="ml-auto hidden items-center gap-0.5 sm:flex">
                <Kbd>Ctrl</Kbd>
                <Kbd>K</Kbd>
              </span>
            </button>
            <div className="ml-auto flex items-center gap-1.5">
              <TimerWidget timer={timer} />
              {(perms.has("tickets.edit") || perms.has("time.own")) && (
                <Menu>
                  <MenuTrigger asChild>
                    <Button variant="primary" size="md" className="hidden sm:inline-flex">
                      <Plus /> Neu
                    </Button>
                  </MenuTrigger>
                  <MenuContent className="w-52">
                    {perms.has("tickets.edit") && (
                      <MenuItem onSelect={() => router.push("/tickets?neu=1")}>
                        <Ticket /> Ticket
                      </MenuItem>
                    )}
                    {perms.has("time.own") && (
                      <MenuItem onSelect={() => ctx.openTimeEntry()}>
                        <Clock /> Zeiteintrag
                      </MenuItem>
                    )}
                  </MenuContent>
                </Menu>
              )}
              <Notifications unread={unread} />
              <Menu>
                <MenuTrigger asChild>
                  <button type="button" className="ml-1 rounded-full outline-offset-2" aria-label="Profilmenü">
                    <Avatar initials={user.initials} className="size-9 bg-brand-soft text-brand-soft-fg ring-0 sm:size-8" />
                  </button>
                </MenuTrigger>
                <MenuContent className="w-64">
                  <div className="px-2.5 py-2">
                    <p className="truncate text-sm font-medium">{user.fullName}</p>
                    <p className="truncate text-xs text-subtle">{user.email}</p>
                    {user.roleName && <p className="mt-1 text-xs text-muted">{user.roleName}</p>}
                  </div>
                  <MenuSeparator />
                  <MenuLabel>Darstellung</MenuLabel>
                  <MenuItem onSelect={() => applyTheme("light")}>
                    <Sun /> Hell {user.theme === "light" && <span className="ml-auto text-brand">●</span>}
                  </MenuItem>
                  <MenuItem onSelect={() => applyTheme("dark")}>
                    <Moon /> Dunkel {user.theme === "dark" && <span className="ml-auto text-brand">●</span>}
                  </MenuItem>
                  <MenuItem onSelect={() => applyTheme("system")}>
                    <Monitor /> Wie System {user.theme === "system" && <span className="ml-auto text-brand">●</span>}
                  </MenuItem>
                  <MenuSeparator />
                  <MenuItem asChild>
                    <Link href="/konto">
                      <UserCog /> Konto und Sicherheit
                    </Link>
                  </MenuItem>
                  {devSwitch && (
                    <MenuItem asChild>
                      <Link href="/dev/rollen">
                        <UserCog /> Rolle wechseln (Entwicklung)
                      </Link>
                    </MenuItem>
                  )}
                  <MenuSeparator />
                  <form action="/abmelden" method="post">
                    <MenuItem asChild destructive>
                      <button type="submit" className="w-full">
                        <LogOut /> Abmelden
                      </button>
                    </MenuItem>
                  </form>
                </MenuContent>
              </Menu>
            </div>
          </header>
          <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-5 sm:px-6 sm:py-6">{children}</main>
        </div>
      </div>
      <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} nav={nav} />
      <TimeEntrySheet open={entryOpen} onOpenChange={setEntryOpen} prefill={prefill} canEditOthers={perms.has("time.others.edit")} />
    </ShellProvider>
  );
}
