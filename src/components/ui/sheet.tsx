"use client";
import * as React from "react";
import { Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/** Seitlich öffnendes Panel für Formulare und Detailansichten. */
export function Sheet({
  open, onOpenChange, title, description, children, footer, width = "md", trigger,
}: {
  open?: boolean; onOpenChange?: (o: boolean) => void; title: React.ReactNode; description?: React.ReactNode;
  children: React.ReactNode; footer?: React.ReactNode; width?: "sm" | "md" | "lg" | "xl"; trigger?: React.ReactNode;
}) {
  const w = { sm: "sm:max-w-[420px]", md: "sm:max-w-[520px]", lg: "sm:max-w-[680px]", xl: "sm:max-w-[880px]" }[width];
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <D.Trigger asChild>{trigger}</D.Trigger>}
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-overlay data-[state=open]:animate-[fade-in_120ms_ease-out]" />
        <D.Content
          className={cn(
            "fixed right-0 top-0 z-50 flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden border-l border-border bg-surface shadow-pop outline-none",
            "data-[state=open]:animate-[slide-in_180ms_cubic-bezier(.2,.8,.2,1)]",
            w,
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
            <div className="min-w-0">
              <D.Title className="text-base font-semibold text-fg">{title}</D.Title>
              {description ? <D.Description className="mt-0.5 text-sm text-subtle">{description}</D.Description> : <D.Description className="sr-only">{typeof title === "string" ? title : "Panel"}</D.Description>}
            </div>
            <D.Close className="-mr-1 rounded-md p-1 text-subtle hover:bg-surface-3 hover:text-fg" aria-label="Schliessen">
              <X className="size-4" />
            </D.Close>
          </div>
          {/* Aktionen direkt unter dem Titel: bleiben sichtbar, auch wenn das Fenster höher als der Bildschirm ist */}
          {footer && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-b border-border bg-surface-2 px-5 py-2.5">{footer}</div>}
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export function Modal({ open, onOpenChange, title, description, children, footer, trigger, className }: {
  open?: boolean; onOpenChange?: (o: boolean) => void; title: React.ReactNode; description?: React.ReactNode; children?: React.ReactNode; footer?: React.ReactNode; trigger?: React.ReactNode; className?: string;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <D.Trigger asChild>{trigger}</D.Trigger>}
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-overlay" />
        <D.Content className={cn("fixed left-1/2 top-[15vh] z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-lg border border-border bg-surface shadow-pop outline-none", className)}>
          <div className="px-5 pt-4">
            <D.Title className="text-base font-semibold">{title}</D.Title>
            {description ? <D.Description className="mt-1 text-sm text-muted">{description}</D.Description> : <D.Description className="sr-only">Dialog</D.Description>}
          </div>
          {children && <div className="px-5 py-4">{children}</div>}
          {footer && <div className="flex justify-end gap-2 border-t border-border bg-surface-2 px-5 py-3 rounded-b-lg">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
