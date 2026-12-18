import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function PageHeader({
  title, description, actions, crumbs, className, meta,
}: {
  title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; crumbs?: { href?: string; label: string }[]; className?: string; meta?: React.ReactNode;
}) {
  return (
    <div className={cn("mb-5 flex flex-col gap-3 md:flex-row md:items-end md:justify-between", className)}>
      <div className="min-w-0">
        {crumbs && crumbs.length > 0 && (
          <nav aria-label="Pfad" className="mb-1.5 flex flex-wrap items-center gap-1 text-xs text-subtle">
            {crumbs.map((c, i) => (
              <span key={i} className="flex items-center gap-1">
                {i > 0 && <ChevronRight className="size-3" />}
                {c.href ? (
                  <Link href={c.href} className="hover:text-fg">
                    {c.label}
                  </Link>
                ) : (
                  <span>{c.label}</span>
                )}
              </span>
            ))}
          </nav>
        )}
        <h1 className="truncate text-[19px] font-semibold leading-7 tracking-[-0.01em] text-fg">{title}</h1>
        {description && <p className="mt-0.5 text-sm text-subtle">{description}</p>}
        {meta && <div className="mt-2 flex flex-wrap items-center gap-2">{meta}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Tabs({ items, active }: { items: { href: string; label: string; count?: number | null }[]; active: string }) {
  return (
    <div className="-mx-1 mb-5 overflow-x-auto border-b border-border">
      <nav className="flex min-w-max gap-1 px-1" aria-label="Unterbereiche">
        {items.map((t) => {
          const on = t.href === active;
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={on ? "page" : undefined}
              className={cn(
                "relative -mb-px flex items-center gap-1.5 border-b-2 px-2.5 pb-2.5 pt-1 text-sm transition-colors",
                on ? "border-brand font-medium text-fg" : "border-transparent text-muted hover:text-fg",
              )}
            >
              {t.label}
              {t.count != null && <span className="rounded bg-surface-3 px-1.5 text-2xs font-medium text-subtle tabular">{t.count}</span>}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
