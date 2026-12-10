// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
/**
 * What a list row is identified BY — the key React renders it under and the
 * value selection tracks it by.
 *
 * Most models use their integer primary key. A model generated `--public-id`
 * (hodor schema-grammar/issues/02) never sends that key to the client at all:
 * its response schema declares a `publicId` uuid and no `id`, so the integer
 * is stripped before the row leaves the server.
 */

export type RowId = string | number;

/**
 * A row this kit can key and select.
 *
 * Both members declare both properties — one required, one optional — so that
 * reading either needs no narrowing at a call site. A union of two disjoint
 * shapes would make every existing `row.id` a type error.
 */
export type Identified =
  | { id: number; publicId?: string | undefined }
  | { id?: number | undefined; publicId: string };

/** The id a row is keyed by: its integer key, or its public uuid. */
export function rowKeyBase(row: Identified): RowId {
  const key = row.id ?? row.publicId;
  // The union guarantees one of the two is present; TypeScript cannot see
  // through it to say which.
  return key as RowId;
}
