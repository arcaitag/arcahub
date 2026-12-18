import * as React from "react";
import { cn } from "@/lib/utils";

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return <kbd className={cn("inline-flex h-5 items-center rounded border border-border bg-surface px-1.5 font-sans text-[10.5px] font-medium text-subtle", className)}>{children}</kbd>;
}

export function Avatar({ initials, className, title }: { initials: string; className?: string; title?: string }) {
  return (
    <span title={title} className={cn("inline-flex size-7 shrink-0 select-none items-center justify-center rounded-full bg-surface-3 text-[11px] font-semibold text-muted ring-1 ring-border", className)}>
      {initials}
    </span>
  );
}

export function Separator({ className }: { className?: string }) {
  return <div className={cn("h-px w-full bg-border", className)} />;
}

export function EmptyState({ icon, title, description, action, className }: { icon?: React.ReactNode; title: string; description?: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-12 text-center", className)}>
      {icon && <div className="mb-3 flex size-10 items-center justify-center rounded-lg bg-surface-3 text-subtle [&_svg]:size-5">{icon}</div>}
      <p className="text-sm font-medium text-fg">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-subtle">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-surface-3", className)} />;
}

export function Progress({ value, className, tone }: { value: number; className?: string; tone?: "brand" | "green" | "amber" }) {
  const v = Math.max(0, Math.min(100, value));
  const color = tone === "green" ? "var(--tone-green-dot)" : tone === "amber" ? "var(--tone-amber-dot)" : "var(--brand)";
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-surface-3", className)} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-[width]" style={{ width: `${v}%`, background: color }} />
    </div>
  );
}

export function DescList({ items, className }: { items: { label: string; value: React.ReactNode }[]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-[minmax(110px,38%)_1fr] gap-x-4 gap-y-2.5 text-sm", className)}>
      {items.map((it) => (
        <React.Fragment key={it.label}>
          <dt className="text-subtle">{it.label}</dt>
          <dd className="min-w-0 break-words text-fg">{it.value ?? "–"}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

export function Notice({ tone = "gray", title, children, className, icon }: { tone?: "gray" | "amber" | "blue" | "red" | "green"; title?: string; children?: React.ReactNode; className?: string; icon?: React.ReactNode }) {
  return (
    <div className={cn("flex gap-2.5 rounded-md border px-3 py-2.5 text-sm", className)} style={{ background: `var(--tone-${tone}-bg)`, borderColor: "transparent", color: `var(--tone-${tone}-fg)` }}>
      {icon && <span className="mt-0.5 shrink-0 [&_svg]:size-4">{icon}</span>}
      <div className="min-w-0">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={cn(title && "mt-0.5", "opacity-90")}>{children}</div>}
      </div>
    </div>
  );
}
