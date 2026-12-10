// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useState } from 'react';

export interface ListQuery<Sort extends string = string> {
  page: number;
  pageSize: number;
  sortBy: Sort;
  sortDir: 'asc' | 'desc';
}

/**
 * Clicking a column header: the active column flips direction, a new column
 * sorts ascending. Pure so the rule is tested without a DOM.
 */
export function nextSortBase<Sort extends string>(
  current: ListQuery<Sort>,
  column: Sort,
): ListQuery<Sort> {
  const sortDir = current.sortBy === column ? (current.sortDir === 'asc' ? 'desc' : 'asc') : 'asc';
  // Re-sorting returns to page 1 — the old offset is meaningless.
  return { ...current, sortBy: column, sortDir, page: 1 };
}

/**
 * The list-query grammar as React state, generic over the contract's sort
 * union so `queryData: { query }` stays fully typed. `toggleSort` takes any
 * string (DataTable hands it a column key) and narrows to the sort union —
 * mark only contract-sortable columns as sortable and the two agree.
 */
export function useListQueryBase<Sort extends string = string>(initial?: Partial<ListQuery<Sort>>) {
  const [query, setQuery] = useState<ListQuery<Sort>>({
    page: 1,
    pageSize: 25,
    sortBy: 'createdAt' as Sort,
    sortDir: 'desc',
    ...initial,
  });
  return {
    query,
    setPage: (page: number) => setQuery((q) => ({ ...q, page: Math.max(1, page) })),
    toggleSort: (column: string) => setQuery((q) => nextSortBase(q, column as Sort)),
  };
}
