// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '../components/ui/button.js';
import { Input } from '../components/ui/input.js';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table.js';
import { AccessDenied } from './AccessDenied.js';
import type { ListQuery } from './listQuery.js';
import { allSelected, matchesFilter, toggleAll, toggleId } from './selection.js';
import { rowKey } from './rowKey.js';
import type { Identified, RowId } from './rowKey.js';

export interface Column<Row> {
  /** Row key. Also the sort column when `sortable` — must match a contract sort field. */
  key: keyof Row & string;
  header: string;
  sortable?: boolean;
  render?: (row: Row) => ReactNode;
}

/** One context-menu entry for a row (right-click). */
export interface RowAction<Row> {
  label: string;
  onSelect: (row: Row) => void;
  /** Styled as destructive (delete and friends). */
  destructive?: boolean;
}

export interface DataTableProps<Row> {
  columns: Column<Row>[];
  rows: Row[] | undefined;
  total: number;
  query: ListQuery;
  onSort: (column: string) => void;
  onPage: (page: number) => void;
  isPending: boolean;
  isError: boolean;
  /**
   * True when the failure was an authorization refusal — `isForbidden(query)`
   * at the call site. Renders as a refusal rather than a fault: no retry, and
   * no "Could not load" pointing the reader at infrastructure that is fine.
   */
  forbidden?: boolean;
  /** The capability the list needs, named in the refusal when known. */
  cap?: string;
  /** Add a checkbox column and, when rows are selected, a bulk-action bar. */
  selectable?: boolean;
  /** Rendered in the bulk bar with the selected ids; return your actions (e.g. a delete button). */
  bulkActions?: (selectedIds: RowId[], clear: () => void) => ReactNode;
  /** Show a page-local quick-filter input that narrows the *loaded* rows (not a server query). */
  filterable?: boolean;
  /** Double-click (open the record — usually the edit form). */
  onRowOpen?: (row: Row) => void;
  /** Right-click context menu entries, per row — return [] for none. */
  rowActions?: (row: Row) => RowAction<Row>[];
  /** Extra class per row (e.g. gray out soft-deleted records). */
  rowClassName?: (row: Row) => string | undefined;
}

function cellText<Row>(column: Column<Row>, row: Row): string {
  const value = column.render ? column.render(row) : row[column.key];
  return typeof value === 'object' ? '' : String(value ?? '');
}

interface MenuState<Row> {
  x: number;
  y: number;
  row: Row;
}

/**
 * The list-query grammar as a shadcn table: sortable headers call onSort
 * (see nextSort), the pager calls onPage (with a type-a-page jump field).
 * Optional row selection (with a bulk-action bar), a page-local quick
 * filter, double-click open, and a right-click context menu. Built on the
 * components/ui primitives — restyle by editing those, not this.
 */
export function DataTableBase<Row extends Identified>({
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
  selectable,
  bulkActions,
  filterable,
  onRowOpen,
  rowActions,
  rowClassName,
}: DataTableProps<Row>) {
  const [selected, setSelected] = useState<Set<RowId>>(new Set());
  const [filter, setFilter] = useState('');
  const [menu, setMenu] = useState<MenuState<Row> | null>(null);
  const [pageInput, setPageInput] = useState(String(query.page));

  // The jump field tracks the live page until the user types.
  useEffect(() => setPageInput(String(query.page)), [query.page]);

  // Any click or Escape dismisses the context menu.
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  // Filtering is page-local: it narrows the rows already loaded, never the query.
  const visible = useMemo(() => {
    if (!rows) return undefined;
    if (!filterable || filter.trim() === '') return rows;
    return rows.filter((row) =>
      matchesFilter(
        columns.map((c) => cellText(c, row)),
        filter,
      ),
    );
  }, [rows, columns, filter, filterable]);

  // A refusal is checked FIRST, and independently of isError: ts-rest
  // resolves non-2xx as data, so a 403 can arrive with isError false.
  if (forbidden) {
    return <AccessDenied {...(cap !== undefined ? { cap } : {})} />;
  }
  if (isError) {
    return <p className="text-sm text-destructive">Could not load.</p>;
  }
  const lastPage = Math.max(1, Math.ceil(total / query.pageSize));
  const visibleIds = visible?.map((r) => rowKey(r)) ?? [];
  const colSpan = columns.length + (selectable ? 1 : 0);
  const clear = () => setSelected(new Set());

  // Commit the jump field: clamp to a page that exists; junk resets.
  const jump = () => {
    const wanted = Number(pageInput);
    if (!Number.isInteger(wanted)) {
      setPageInput(String(query.page));
      return;
    }
    const page = Math.min(lastPage, Math.max(1, wanted));
    setPageInput(String(page));
    if (page !== query.page) onPage(page);
  };

  const menuItems = menu && rowActions ? rowActions(menu.row) : [];

  return (
    <div className="space-y-4">
      {filterable ? (
        <Input
          className="max-w-xs"
          placeholder="Filter these rows…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      ) : null}

      {selectable && selected.size > 0 ? (
        <div className="flex items-center gap-3 rounded-md border border-border bg-secondary/50 px-3 py-2 text-sm">
          <span className="text-muted-foreground">{selected.size} selected</span>
          {bulkActions?.([...selected], clear)}
          <Button variant="ghost" size="sm" className="ml-auto" onClick={clear}>
            Clear
          </Button>
        </div>
      ) : null}

      <div className="rounded-md border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              {selectable ? (
                <TableHead className="w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all on this page"
                    className="h-4 w-4 rounded border-input"
                    checked={allSelected(selected, visibleIds)}
                    onChange={() => setSelected((s) => toggleAll(s, visibleIds))}
                  />
                </TableHead>
              ) : null}
              {columns.map((column) => {
                const active = query.sortBy === column.key;
                const arrow = active ? (query.sortDir === 'asc' ? ' ↑' : ' ↓') : '';
                return (
                  <TableHead key={column.key}>
                    {column.sortable ? (
                      <button
                        type="button"
                        onClick={() => onSort(column.key)}
                        className="inline-flex items-center font-medium hover:text-foreground"
                      >
                        {column.header}
                        {arrow}
                      </button>
                    ) : (
                      column.header
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isPending ? (
              <TableRow>
                <TableCell colSpan={colSpan} className="text-muted-foreground">
                  Loading…
                </TableCell>
              </TableRow>
            ) : visible && visible.length > 0 ? (
              visible.map((row) => (
                <TableRow
                  key={rowKey(row)}
                  data-selected={selected.has(rowKey(row)) || undefined}
                  className={rowClassName?.(row)}
                  onDoubleClick={onRowOpen ? () => onRowOpen(row) : undefined}
                  onContextMenu={
                    rowActions
                      ? (e) => {
                          e.preventDefault();
                          setMenu({ x: e.clientX, y: e.clientY, row });
                        }
                      : undefined
                  }
                >
                  {selectable ? (
                    <TableCell className="w-10">
                      <input
                        type="checkbox"
                        aria-label={`Select row ${rowKey(row)}`}
                        className="h-4 w-4 rounded border-input"
                        checked={selected.has(rowKey(row))}
                        onChange={() => setSelected((s) => toggleId(s, rowKey(row)))}
                      />
                    </TableCell>
                  ) : null}
                  {columns.map((column) => (
                    <TableCell key={column.key}>
                      {column.render ? column.render(row) : String(row[column.key] ?? '')}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={colSpan} className="text-muted-foreground">
                  {filter.trim() === '' ? 'Nothing here yet.' : 'No rows match that filter.'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {menu && menuItems.length > 0 ? (
        <div
          role="menu"
          className="fixed z-50 min-w-40 rounded-md border border-border bg-background p-1 text-sm shadow-lg"
          style={{ top: menu.y, left: menu.x }}
        >
          {menuItems.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={`block w-full rounded-sm px-2 py-1.5 text-left hover:bg-accent ${
                item.destructive ? 'text-destructive' : ''
              }`}
              onClick={() => {
                setMenu(null);
                item.onSelect(menu.row);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}

      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <Button
          variant="outline"
          size="sm"
          disabled={query.page <= 1}
          onClick={() => onPage(query.page - 1)}
        >
          ‹ Prev
        </Button>
        <span className="flex items-center gap-1.5">
          Page
          <Input
            className="h-8 w-14 text-center"
            value={pageInput}
            inputMode="numeric"
            aria-label="Jump to page"
            onChange={(e) => setPageInput(e.target.value)}
            onBlur={jump}
            onKeyDown={(e) => {
              if (e.key === 'Enter') jump();
            }}
          />
          of {lastPage} · {total} total
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={query.page >= lastPage}
          onClick={() => onPage(query.page + 1)}
        >
          Next ›
        </Button>
      </div>
    </div>
  );
}
