// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useRef, type ReactNode } from 'react';
import { Button } from '../components/ui/button.js';
import { Input } from '../components/ui/input.js';
import { Label } from '../components/ui/label.js';
import { DataTable, type Column, type RowAction } from './DataTable.js';
import type { ListQuery } from './listQuery.js';
import type { Identified, RowId } from './rowKey.js';

export interface AdminListScreenProps<Row extends Identified> {
  title: string;
  columns: Column<Row>[];
  rows: Row[] | undefined;
  total: number;
  query: ListQuery;
  onSort: (column: string) => void;
  onPage: (page: number) => void;
  isPending: boolean;
  isError: boolean;
  /** True when the failure was an authorization refusal — `isForbidden(list)`
   *  at the call site. The screen says so instead of reporting a fault. */
  forbidden?: boolean;
  /** The capability this list needs, named in the refusal when known. */
  cap?: string;
  /** Renders the add button (the screen's FAB); omit for read-only lists. */
  onAdd?: (() => void) | undefined;
  addLabel?: string;
  selectable?: boolean;
  bulkActions?: (selectedIds: RowId[], clear: () => void) => ReactNode;
  filterable?: boolean;
  /** Server-side search: debounced (350ms) — wire to the contract's `q` param. */
  onSearch?: ((q: string) => void) | undefined;
  /**
   * Controls in the header, beside the search box: a filter, a mode switch, a
   * link.
   *
   * The header has room for a text search and a show-deleted switch, which is
   * enough for a table whose rows are all the same kind of thing. It is not
   * enough for a discriminated one — a table holding several kinds of record
   * needs a filter, and that filter has to reach the SERVER. `filterable`
   * narrows the page already fetched, so on a 25-row page of 47,000 rows it
   * hides 24 and calls that a filter.
   *
   * Composing the control ABOVE an untouched `<AdminListScreen>` also works and
   * needs nothing from this block; what it cannot do is sit in the header. The
   * alternative an app reached for first — re-implementing the owned wrapper
   * verbatim plus a slot — opts every admin list on that surface out of every
   * future fix to this screen, for one list's filter.
   */
  toolbar?: ReactNode;
  /** Double-click a row (open its edit form). */
  onRowOpen?: ((row: Row) => void) | undefined;
  /** Right-click context menu entries per row (edit / duplicate / delete …). */
  rowActions?: ((row: Row) => RowAction<Row>[]) | undefined;
  /** Extra class per row (gray out soft-deleted records). */
  rowClassName?: ((row: Row) => string | undefined) | undefined;
  /** Soft-delete models: render the "Show deleted" switch (off by default). */
  showDeleted?: boolean | undefined;
  onToggleDeleted?: ((show: boolean) => void) | undefined;
  /** Dialogs and forms live under the table (edit dialog, confirm, …). */
  children?: ReactNode;
}

/**
 * The standard admin list page: heading + add button + optional debounced
 * search + optional show-deleted switch + server-paged DataTable (with
 * double-click open and a right-click menu). Generated screens are ~40-line
 * compositions over this, so every model's list looks and behaves the same
 * by construction — diverge a screen by editing its own file, never this.
 */
export function AdminListScreenBase<Row extends Identified>({
  title,
  columns,
  rows,
  total,
  query,
  onSort,
  onPage,
  isPending,
  isError,
  forbidden,
  cap,
  onAdd,
  addLabel = 'Add',
  selectable,
  bulkActions,
  filterable,
  onSearch,
  toolbar,
  onRowOpen,
  rowActions,
  rowClassName,
  showDeleted,
  onToggleDeleted,
  children,
}: AdminListScreenProps<Row>) {
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const search = (value: string) => {
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => onSearch?.(value.trim()), 350);
  };

  return (
    <section>
      <header className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <div className="flex items-center gap-4">
          {onSearch ? (
            <Input
              type="search"
              className="w-56"
              placeholder={`Search ${title.toLowerCase()}…`}
              aria-label={`Search ${title}`}
              onChange={(e) => search(e.target.value)}
            />
          ) : null}
          {toolbar}
          {onToggleDeleted ? (
            <Label className="flex items-center gap-2 text-sm font-normal text-muted-foreground">
              <input
                type="checkbox"
                role="switch"
                aria-checked={showDeleted ?? false}
                className="h-4 w-4"
                checked={showDeleted ?? false}
                onChange={(e) => onToggleDeleted(e.target.checked)}
              />
              Show deleted
            </Label>
          ) : null}
        </div>
      </header>
      <DataTable
        columns={columns}
        rows={rows}
        total={total}
        query={query}
        onSort={onSort}
        onPage={onPage}
        isPending={isPending}
        isError={isError}
        {...(forbidden !== undefined ? { forbidden } : {})}
        {...(cap !== undefined ? { cap } : {})}
        {...(selectable !== undefined ? { selectable } : {})}
        {...(bulkActions !== undefined ? { bulkActions } : {})}
        {...(filterable !== undefined ? { filterable } : {})}
        {...(onRowOpen ? { onRowOpen } : {})}
        {...(rowActions ? { rowActions } : {})}
        {...(rowClassName ? { rowClassName } : {})}
      />
      {children}
      {onAdd ? (
        <Button
          onClick={onAdd}
          aria-label={addLabel}
          className="fixed bottom-6 right-6 z-40 h-14 rounded-full px-6 text-base shadow-lg"
        >
          <span className="mr-1 text-xl leading-none">+</span>
          {addLabel}
        </Button>
      ) : null}
    </section>
  );
}
