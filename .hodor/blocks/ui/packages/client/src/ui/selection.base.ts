// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
/** Row-selection set operations for DataTable — pure so the rules are tested without a DOM. */

import type { RowId } from './rowKey.js';

export function toggleIdBase(selected: ReadonlySet<RowId>, id: RowId): Set<RowId> {
  const next = new Set(selected);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** Select-all header toggle: if every visible row is already selected, clear them; else add them all. */
export function toggleAllBase(selected: ReadonlySet<RowId>, visibleIds: RowId[]): Set<RowId> {
  const next = new Set(selected);
  if (allSelectedBase(selected, visibleIds)) {
    for (const id of visibleIds) next.delete(id);
  } else {
    for (const id of visibleIds) next.add(id);
  }
  return next;
}

/** True only when there is something visible and all of it is selected. */
export function allSelectedBase(selected: ReadonlySet<RowId>, visibleIds: RowId[]): boolean {
  return visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));
}

/** Page-local quick filter: does any string-rendered cell contain the term (case-insensitive)? */
export function matchesFilterBase(haystacks: string[], term: string): boolean {
  const needle = term.trim().toLowerCase();
  if (needle === '') return true;
  return haystacks.some((h) => h.toLowerCase().includes(needle));
}
