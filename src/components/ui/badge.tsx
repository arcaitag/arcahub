import * as React from "react";
import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/labels";

export function Badge({ tone = "gray", dot, className, children }: { tone?: Tone; dot?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <span
      className={cn("inline-flex h-5 items-center gap-1.5 whitespace-nowrap rounded-[5px] px-1.5 text-xs font-medium", className)}
      style={{ background: `var(--tone-${tone}-bg)`, color: `var(--tone-${tone}-fg)` }}
    >
      {dot && <span className="size-1.5 rounded-full" style={{ background: `var(--tone-${tone}-dot)` }} />}
      {children}
    </span>
  );
}

export function Dot({ tone = "gray", className }: { tone?: Tone; className?: string }) {
  return <span className={cn("inline-block size-2 rounded-full", className)} style={{ background: `var(--tone-${tone}-dot)` }} />;
}
