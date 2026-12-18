"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function PortalNav({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto">
      {items.map((i) => {
        const active = i.href === "/portal" ? path === "/portal" : path.startsWith(i.href);
        return <Link key={i.href} href={i.href} className={cn("whitespace-nowrap rounded-md px-3 py-1.5 text-sm", active ? "bg-brand-soft font-medium text-brand-soft-fg" : "text-muted hover:bg-surface-3 hover:text-fg")}>{i.label}</Link>;
      })}
    </nav>
  );
}
