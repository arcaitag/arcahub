"use client";
import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NewTicketSheet } from "@/components/tickets/new-ticket-sheet";

export function NewTicketButton({ autoOpen, defaults, label = "Neues Ticket", variant = "primary" }: { autoOpen?: boolean; defaults?: React.ComponentProps<typeof NewTicketSheet>["defaults"]; label?: string; variant?: "primary" | "secondary" }) {
  const [open, setOpen] = React.useState(!!autoOpen);
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  React.useEffect(() => {
    if (autoOpen) setOpen(true);
  }, [autoOpen]);
  const change = (o: boolean) => {
    setOpen(o);
    if (!o && sp.get("neu")) {
      const q = new URLSearchParams(sp.toString());
      q.delete("neu");
      router.replace(`${pathname}${q.size ? `?${q}` : ""}`, { scroll: false });
    }
  };
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        <Plus /> {label}
      </Button>
      <NewTicketSheet open={open} onOpenChange={change} defaults={defaults} />
    </>
  );
}
