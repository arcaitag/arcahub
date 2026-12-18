"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronsLeft, ChevronsRight } from "lucide-react";
import { ArcaLogo } from "@/components/app/logo";
import { NavIcon } from "@/components/app/icon";
import { Tooltip } from "@/components/ui/menu";
import type { NavSection } from "@/lib/nav";
import { cn } from "@/lib/utils";

export function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

export function SidebarNav({ sections, collapsed, badges, onNavigate, large }: { sections: NavSection[]; collapsed: boolean; badges: Record<string, number>; onNavigate?: () => void; large?: boolean }) {
  const pathname = usePathname();
  return (
    <nav className={cn("flex-1 overflow-y-auto pb-4", large ? "px-3" : "px-2.5")} aria-label="Hauptnavigation">
      {sections.map((s) => (
        <div key={s.label} className={cn(large ? "mt-6 first:mt-2" : "mt-5 first:mt-1")}>
          {collapsed ? <div className="mx-2 mb-2 h-px bg-border" /> : <p className={cn("mb-1.5 font-semibold text-subtle", large ? "px-3 text-[13px]" : "px-2.5 text-xs")}>{s.label}</p>}
          <ul className={cn(large ? "space-y-1" : "space-y-0.5")}>
            {s.items.map((it) => {
              const on = isActive(pathname, it.href);
              const badge = it.badge ? badges[it.badge] : 0;
              const link = (
                <Link
                  href={it.href}
                  onClick={onNavigate}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "group relative flex items-center transition-colors",
                    large ? "h-12 gap-3 rounded-xl px-2 text-[16px]" : "h-9 gap-2.5 rounded-lg px-2.5 text-sm",
                    on ? "bg-brand-soft font-semibold text-brand-soft-fg" : "text-muted hover:bg-surface-3 hover:text-fg active:bg-surface-3",
                    collapsed && "justify-center px-0",
                  )}
                >
                  {large ? (
                    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-[11px] transition-colors", on ? "bg-brand text-white shadow-xs" : "bg-surface-3 text-muted")}>
                      <NavIcon name={it.icon} className="size-[19px]" />
                    </span>
                  ) : (
                    <NavIcon name={it.icon} className={cn("size-[18px] shrink-0", on ? "text-brand" : "text-subtle group-hover:text-muted")} />
                  )}
                  {!collapsed && <span className="truncate">{it.label}</span>}
                  {!collapsed && badge > 0 && <span className={cn("ml-auto rounded-full px-2 font-semibold tabular", large ? "bg-brand text-xs leading-6 text-white" : "bg-surface-3 text-2xs leading-5 text-muted")}>{badge}</span>}
                  {collapsed && badge > 0 && <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-brand" />}
                </Link>
              );
              return (
                <li key={it.href}>
                  {collapsed ? (
                    <Tooltip content={it.label} side="right">
                      {link}
                    </Tooltip>
                  ) : (
                    link
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function Sidebar({ sections, collapsed, onToggle, badges }: { sections: NavSection[]; collapsed: boolean; onToggle: () => void; badges: Record<string, number> }) {
  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border bg-surface-2 transition-[width] duration-200 lg:flex",
        collapsed ? "w-[64px]" : "w-[248px]",
      )}
    >
      <div className={cn("flex h-14 items-center gap-2 px-4", collapsed && "justify-center px-0")}>
        <Link href="/" aria-label="ARCA Hub Startseite" className="flex min-w-0 items-center gap-2">
          {collapsed ? (
            <span className="flex size-7 items-center justify-center rounded-md bg-brand text-[13px] font-bold text-white">A</span>
          ) : (
            <>
              <ArcaLogo className="h-[17px] w-auto" />
              <span className="border-l border-border pl-2 text-sm font-semibold text-fg">Hub</span>
            </>
          )}
        </Link>
      </div>
      <SidebarNav sections={sections} collapsed={collapsed} badges={badges} />
      <div className={cn("border-t border-border p-2.5", collapsed && "flex justify-center")}>
        <button
          type="button"
          onClick={onToggle}
          className={cn("flex h-8 items-center gap-2 rounded-md px-2.5 text-xs text-subtle hover:bg-surface-3 hover:text-fg", collapsed ? "w-8 justify-center px-0" : "w-full")}
          aria-label={collapsed ? "Navigation ausklappen" : "Navigation einklappen"}
        >
          {collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
          {!collapsed && "Einklappen"}
        </button>
      </div>
    </aside>
  );
}
