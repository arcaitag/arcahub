"use client";
import * as React from "react";
import { Command } from "cmdk";
import { Check, ChevronDown, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/menu";
import { fieldBase } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type ComboOption = { value: string; label: string; hint?: string };

/** Durchsuchbare Auswahl. Mit `name` wird der Wert in Formularen übermittelt. */
export function Combo({
  options, value, defaultValue, onChange, name, placeholder = "Auswählen …", emptyText = "Keine Treffer", clearable = true, disabled, className, id, required,
}: {
  options: ComboOption[]; value?: string | null; defaultValue?: string | null; onChange?: (v: string | null) => void; name?: string; placeholder?: string;
  emptyText?: string; clearable?: boolean; disabled?: boolean; className?: string; id?: string; required?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [inner, setInner] = React.useState<string | null>(defaultValue ?? null);
  const current = value !== undefined ? value : inner;
  const selected = options.find((o) => o.value === current);
  const set = (v: string | null) => {
    if (value === undefined) setInner(v);
    onChange?.(v);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      {name && <input type="hidden" name={name} value={current ?? ""} required={required} />}
      <PopoverTrigger asChild disabled={disabled}>
        <button type="button" id={id} className={cn(fieldBase, "flex h-8 items-center justify-between gap-2 text-left", !selected && "text-subtle", className)}>
          <span className="truncate">{selected ? selected.label : placeholder}</span>
          <span className="flex shrink-0 items-center gap-1">
            {clearable && selected && !disabled && (
              <span
                role="button"
                tabIndex={-1}
                aria-label="Auswahl entfernen"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  set(null);
                }}
                className="rounded p-0.5 text-subtle hover:bg-surface-3 hover:text-fg"
              >
                <X className="size-3" />
              </span>
            )}
            <ChevronDown className="size-3.5 text-subtle" />
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-[240px] p-0">
        <Command loop filter={(v, search, keywords) => ((v + " " + (keywords ?? []).join(" ")).toLowerCase().includes(search.toLowerCase()) ? 1 : 0)}>
          <div className="border-b border-border px-2.5">
            <Command.Input autoFocus placeholder="Suchen …" className="h-9 w-full bg-transparent text-sm outline-none placeholder:text-subtle" />
          </div>
          <Command.List className="max-h-64 overflow-y-auto p-1">
            <Command.Empty className="px-2 py-3 text-center text-sm text-subtle">{emptyText}</Command.Empty>
            {options.map((o) => (
              <Command.Item
                key={o.value}
                value={o.label + " " + o.value}
                keywords={o.hint ? [o.hint] : undefined}
                onSelect={() => {
                  set(o.value);
                  setOpen(false);
                }}
                className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm data-[selected=true]:bg-surface-3"
              >
                <Check className={cn("size-3.5 shrink-0 text-brand", o.value === current ? "opacity-100" : "opacity-0")} />
                <span className="truncate">{o.label}</span>
                {o.hint && <span className="ml-auto shrink-0 text-xs text-subtle">{o.hint}</span>}
              </Command.Item>
            ))}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
