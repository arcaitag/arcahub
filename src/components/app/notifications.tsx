"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, AtSign, UserCheck, MessageSquare, AlarmClock, Wrench, FileWarning, Inbox } from "lucide-react";
import { listNotifications, markNotificationsRead, type NotificationItem } from "@/lib/actions/shell";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/menu";
import { Button } from "@/components/ui/button";
import { fmtRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

const ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  erwaehnung: AtSign, zuweisung: UserCheck, antwort: MessageSquare, wiedervorlage: AlarmClock, wartung: Wrench, vertrag: FileWarning, lizenz: FileWarning,
  inventar: FileWarning, dokumentation: FileWarning, email: Inbox,
};

export function Notifications({ unread }: { unread: number }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<NotificationItem[] | null>(null);

  React.useEffect(() => {
    if (!open) return;
    listNotifications().then(setItems).catch(() => setItems([]));
  }, [open]);

  const markAll = async () => {
    await markNotificationsRead();
    setItems((xs) => xs?.map((x) => ({ ...x, read_at: x.read_at ?? new Date().toISOString() })) ?? null);
    router.refresh();
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className="relative flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-3 hover:text-fg" aria-label={`Benachrichtigungen${unread ? `, ${unread} ungelesen` : ""}`}>
          <Bell className="size-[17px]" strokeWidth={1.8} />
          {unread > 0 && <span className="absolute right-1 top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-brand px-1 text-[9px] font-bold leading-none text-white">{unread > 9 ? "9+" : unread}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[380px] p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <p className="text-sm font-semibold">Benachrichtigungen</p>
          <Button variant="ghost" size="sm" onClick={markAll} disabled={!items?.some((i) => !i.read_at)}>
            <CheckCheck /> Alle gelesen
          </Button>
        </div>
        <div className="max-h-[420px] overflow-y-auto">
          {items === null ? (
            <p className="px-4 py-8 text-center text-sm text-subtle">Wird geladen …</p>
          ) : items.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-subtle">Keine Benachrichtigungen</p>
          ) : (
            <ul className="divide-y divide-border">
              {items.map((n) => {
                const Icon = ICON[n.kind] ?? Bell;
                const body = (
                  <div className={cn("flex gap-3 px-4 py-3 hover:bg-surface-2", !n.read_at && "bg-brand-soft/40")}>
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-surface-3 text-muted">
                      <Icon className="size-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={cn("text-sm", !n.read_at ? "font-medium text-fg" : "text-muted")}>{n.title}</p>
                      {n.body && <p className="mt-0.5 line-clamp-2 text-xs text-subtle">{n.body}</p>}
                      <p className="mt-1 text-2xs text-subtle">{fmtRelative(n.created_at)}</p>
                    </div>
                    {!n.read_at && <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" />}
                  </div>
                );
                return (
                  <li key={n.id}>
                    {n.link && n.link.startsWith("/") ? (
                      <Link
                        href={n.link}
                        onClick={() => {
                          setOpen(false);
                          if (!n.read_at) markNotificationsRead([n.id]);
                        }}
                      >
                        {body}
                      </Link>
                    ) : (
                      body
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
