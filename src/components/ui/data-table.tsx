"use client";
import * as React from "react";
import {
  createColumnHelper, createSortedRowModel, rowSelectionFeature, rowSortingFeature, sortFns, tableFeatures, useTable,
  type ColumnDef, type RowSelectionState, type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

export const tableFeat = tableFeatures({ rowSortingFeature, rowSelectionFeature, sortedRowModel: createSortedRowModel(), sortFns });
export type Feat = typeof tableFeat;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Rec = Record<string, any>;
export const columnHelper = <T extends Rec>() => createColumnHelper<Feat, T>();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DataColumn<T extends Rec> = ColumnDef<Feat, T, any>;

/**
 * Dichte, sortierbare Tabelle (TanStack Table). Optional mit Zeilenauswahl.
 * meta.className auf einer Spalte steuert Breite/Ausrichtung/Responsiveness.
 */
export function DataTable<T extends { id: string }>({
  data, columns, onRowClick, rowHref, selectable, onSelectionChange, initialSort, empty, className, rowClassName,
}: {
  data: T[];
  columns: DataColumn<T>[];
  onRowClick?: (row: T) => void;
  rowHref?: (row: T) => string;
  selectable?: boolean;
  onSelectionChange?: (ids: string[]) => void;
  initialSort?: SortingState;
  empty?: React.ReactNode;
  className?: string;
  rowClassName?: (row: T) => string | undefined;
}) {
  const [sorting, setSorting] = React.useState<SortingState>(initialSort ?? []);
  const [selection, setSelection] = React.useState<RowSelectionState>({});
  const table = useTable({
    features: tableFeat,
    columns,
    data,
    getRowId: (r: T) => r.id,
    state: { sorting, rowSelection: selection },
    onSortingChange: setSorting,
    onRowSelectionChange: setSelection,
    enableRowSelection: !!selectable,
  });

  React.useEffect(() => {
    onSelectionChange?.(Object.keys(selection).filter((k) => selection[k]));
  }, [selection, onSelectionChange]);

  // Auswahl zurücksetzen, wenn sich die Daten ändern (z. B. nach Filter)
  React.useEffect(() => setSelection({}), [data]);

  const rows = table.getRowModel().rows;
  const allSelected = rows.length > 0 && rows.every((r) => selection[r.id]);
  const someSelected = rows.some((r) => selection[r.id]);

  const go = (e: React.MouseEvent, row: T) => {
    if ((e.target as HTMLElement).closest("a,button,input,label,select,[data-no-row-click]")) return;
    const href = rowHref?.(row);
    if (href) {
      if (e.metaKey || e.ctrlKey) window.open(href, "_blank");
      else window.location.assign(href);
    } else onRowClick?.(row);
  };

  return (
    <>
    {/* Handy: Zeilen als Karten. Erste Spalte als Kennung, zweite als Titel, übrige als Label/Wert. */}
    <div className={cn("md:hidden", className)}>
      {rows.length === 0 ? (
        empty ?? <p className="px-4 py-10 text-center text-sm text-subtle">Keine Einträge</p>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((row) => {
            const cells = row.getAllCells().filter((c) => ((c.column.columnDef.meta ?? {}) as { mobile?: string }).mobile !== "hide");
            const [first, second, ...rest] = cells;
            const clickable = !!rowHref || !!onRowClick;
            return (
              <li key={row.id} className={cn("flex gap-3 px-4 py-3", clickable && "cursor-pointer active:bg-surface-2", selection[row.id] && "bg-brand-soft/40", rowClassName?.(row.original))} onClick={(e) => go(e, row.original)}>
                {selectable && (
                  <input type="checkbox" aria-label="Auswählen" className="mt-1 size-4 shrink-0 accent-[var(--brand)]" checked={!!selection[row.id]} onChange={row.getToggleSelectedHandler()} />
                )}
                <div className="min-w-0 flex-1 space-y-1.5 text-sm">
                  {first && <div className="min-w-0 text-xs text-subtle [&_*]:max-w-full"><table.FlexRender cell={first} /></div>}
                  {second && <div className="min-w-0 [&_*]:!min-w-0 [&_*]:max-w-full"><table.FlexRender cell={second} /></div>}
                  {rest.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                      {rest.map((c) => (
                        <div key={c.id} className="min-w-0 max-w-full truncate [&_*]:max-w-full">
                          <table.FlexRender cell={c} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
    <div className={cn("hidden overflow-x-auto md:block", className)}>
      <table className="w-full border-collapse text-sm">
        <thead>
          {table.getHeaderGroups().map((g) => (
            <tr key={g.id} className="border-b border-border">
              {selectable && (
                <th className="w-9 bg-surface-2 py-2 pl-4 pr-1 text-left">
                  <input
                    type="checkbox"
                    aria-label="Alle auswählen"
                    className="size-3.5 accent-[var(--brand)]"
                    checked={allSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = !allSelected && someSelected;
                    }}
                    onChange={(e) => setSelection(e.target.checked ? Object.fromEntries(rows.map((r) => [r.id, true])) : {})}
                  />
                </th>
              )}
              {g.headers.map((h) => {
                const canSort = h.column.getCanSort();
                const dir = h.column.getIsSorted();
                const meta = (h.column.columnDef.meta ?? {}) as { className?: string };
                return (
                  <th key={h.id} className={cn("whitespace-nowrap bg-surface-2 px-3 py-2 text-left text-xs font-medium text-subtle first:pl-4 last:pr-4", meta.className)}>
                    {h.isPlaceholder ? null : canSort ? (
                      <button type="button" onClick={h.column.getToggleSortingHandler()} className="-mx-1 inline-flex items-center gap-1 rounded px-1 hover:text-fg">
                        <table.FlexRender header={h} />
                        {dir === "asc" ? <ArrowUp className="size-3" /> : dir === "desc" ? <ArrowDown className="size-3" /> : <ChevronsUpDown className="size-3 opacity-40" />}
                      </button>
                    ) : (
                      <table.FlexRender header={h} />
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length + (selectable ? 1 : 0)}>{empty ?? <p className="px-4 py-10 text-center text-sm text-subtle">Keine Einträge</p>}</td>
            </tr>
          ) : (
            rows.map((row) => {
              const href = rowHref?.(row.original);
              const clickable = !!href || !!onRowClick;
              return (
                <tr
                  key={row.id}
                  className={cn(
                    "group border-b border-border last:border-0",
                    clickable && "cursor-pointer hover:bg-surface-2",
                    selection[row.id] && "bg-brand-soft/40",
                    rowClassName?.(row.original),
                  )}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest("a,button,input,label,[data-no-row-click]")) return;
                    if (href) {
                      if (e.metaKey || e.ctrlKey) window.open(href, "_blank");
                      else window.location.assign(href);
                    } else onRowClick?.(row.original);
                  }}
                >
                  {selectable && (
                    <td className="w-9 py-2 pl-4 pr-1 align-middle">
                      <input type="checkbox" aria-label="Auswählen" className="size-3.5 accent-[var(--brand)]" checked={!!selection[row.id]} onChange={row.getToggleSelectedHandler()} />
                    </td>
                  )}
                  {row.getAllCells().map((cell) => {
                    const meta = (cell.column.columnDef.meta ?? {}) as { className?: string };
                    return (
                      <td key={cell.id} className={cn("h-10 px-3 py-1.5 align-middle first:pl-4 last:pr-4", meta.className)}>
                        <table.FlexRender cell={cell} />
                      </td>
                    );
                  })}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
    </>
  );
}
