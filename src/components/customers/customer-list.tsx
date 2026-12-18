"use client";
import * as React from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { DataTable, columnHelper, type DataColumn } from "@/components/ui/data-table";
import { Input } from "@/components/ui/input";
import { Avatar, Progress } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";

type Row = { id: string; number: string; name: string; city: string | null; status: string; is_internal: boolean; manager: string | null; managerInitials: string | null; open: number; assets: number; docs: number | null };
const h = columnHelper<Row>();
const columns: DataColumn<Row>[] = [
  h.accessor("number", { header: "Nr.", cell: (c) => <span className="tabular text-subtle">{c.getValue()}</span>, meta: { className: "w-24" } }),
  h.accessor("name", {
    header: "Kunde",
    cell: (c) => (
      <span className="flex items-center gap-2">
        <Link href={`/kunden/${c.row.original.id}`} className="font-medium hover:text-brand">
          {c.getValue()}
        </Link>
        {c.row.original.is_internal && <Badge tone="brand">Intern</Badge>}
        {c.row.original.status !== "aktiv" && <Badge tone="gray">{c.row.original.status === "interessent" ? "Interessent" : "Inaktiv"}</Badge>}
      </span>
    ),
  }),
  h.accessor("city", { header: "Ort", cell: (c) => <span className="text-muted">{c.getValue() ?? "–"}</span>, meta: { className: "hidden md:table-cell" } }),
  h.accessor("open", { header: "Offene Tickets", cell: (c) => <span className="tabular">{c.getValue() || "–"}</span>, meta: { className: "text-right w-32" } }),
  h.accessor("assets", { header: "Geräte", cell: (c) => <span className="tabular text-muted">{c.getValue() || "–"}</span>, meta: { className: "hidden lg:table-cell text-right w-24" } }),
  h.accessor("docs", {
    header: "Dokumentation",
    cell: (c) =>
      c.getValue() === null ? (
        <span className="text-xs text-subtle">keine Vorgaben</span>
      ) : (
        <span className="flex items-center gap-2">
          <Progress value={c.getValue()!} tone={c.getValue()! >= 80 ? "green" : c.getValue()! >= 50 ? "amber" : "brand"} className="w-20" />
          <span className="w-9 text-right text-xs tabular text-muted">{c.getValue()} %</span>
        </span>
      ),
    meta: { className: "hidden lg:table-cell w-40" },
  }),
  h.accessor("manager", {
    header: "Verantwortlich",
    cell: (c) => (c.getValue() ? <span className="flex items-center gap-2"><Avatar initials={c.row.original.managerInitials ?? "?"} className="size-6 text-[10px]" /><span className="hidden truncate text-muted xl:inline">{c.getValue()}</span></span> : <span className="text-subtle">–</span>),
    meta: { className: "hidden sm:table-cell" },
  }),
];

export function CustomerList({ rows }: { rows: Row[] }) {
  const [q, setQ] = React.useState("");
  const filtered = React.useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rows.filter((r) => `${r.name} ${r.number} ${r.city ?? ""}`.toLowerCase().includes(s)) : rows;
  }, [rows, q]);
  return (
    <>
      <div className="border-b border-border p-3">
        <div className="relative max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, Nummer oder Ort" className="pl-8" aria-label="Kunden filtern" />
        </div>
      </div>
      <DataTable data={filtered} columns={columns} rowHref={(r) => `/kunden/${r.id}`} />
    </>
  );
}
