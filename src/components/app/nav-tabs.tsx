"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** Unternavigation (z. B. Kundenakte). Aktiver Eintrag über den Pfad. */
export function NavTabs({ base, items }: { base: string; items: { slug: string; label: string; count?: number | null }[] }) {
  const pathname = usePathname();
  return (
    <div className="-mx-1 mb-5 overflow-x-auto border-b border-border">
      <nav className="flex min-w-max gap-0.5 px-1" aria-label="Unterbereiche">
        {items.map((t) => {
          const href = t.slug ? `${base}/${t.slug}` : base;
          const on = t.slug ? pathname === href || pathname.startsWith(href + "/") : pathname === base;
          return (
            <Link
              key={t.slug}
              href={href}
              aria-current={on ? "page" : undefined}
              className={cn("relative -mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 pb-2.5 pt-1 text-sm transition-colors", on ? "border-brand font-medium text-fg" : "border-transparent text-muted hover:text-fg")}
            >
              {t.label}
              {t.count ? <span className="rounded bg-surface-3 px-1.5 text-2xs font-medium tabular text-subtle">{t.count}</span> : null}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
