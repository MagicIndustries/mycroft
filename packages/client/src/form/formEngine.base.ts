// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
/** Pure pieces of the HodorForm engine — tested without a DOM. */

/** TanStack field errors arrive as strings or issue objects; normalize. */
export function firstErrorBase(errors: ReadonlyArray<unknown> | undefined): string | undefined {
  const first = errors?.[0];
  if (first === undefined || first === null) return undefined;
  if (typeof first === 'string') return first;
  const message = (first as { message?: unknown }).message;
  return typeof message === 'string' ? message : String(first);
}

/**
 * The error a field shows, by precedence: local validation first, then the
 * server's issue for that field — unless the user has edited the field
 * since the server replied (their new attempt deserves a clean slate).
 */
export function fieldErrorForBase(
  local: string | undefined,
  server: string | undefined,
  editedSinceServer: boolean,
): string | undefined {
  if (local) return local;
  if (server && !editedSinceServer) return server;
  return undefined;
}

/** Names that read as long-form text — SchemaForm renders a textarea. */
const LONG_TEXT = new Set(['body', 'description', 'excerpt', 'content', 'notes', 'bio', 'summary']);
export function isLongTextNameBase(name: string): boolean {
  return LONG_TEXT.has(name);
}

/** The source field a slug should follow, if the shape has one. */
export function slugSourceBase(names: ReadonlyArray<string>): string | undefined {
  if (names.includes('title')) return 'title';
  if (names.includes('name')) return 'name';
  return undefined;
}
