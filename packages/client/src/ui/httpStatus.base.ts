// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).

/**
 * Is this query's failure an authorization refusal rather than a fault?
 *
 * The distinction matters because the two are opposite kinds of event and a
 * screen that collapses them describes a symptom instead of a cause it
 * already has. A real incident: six lists rendered "Could not load", the app
 * author reasonably inferred infrastructure and said the database was down.
 * The database was fine — every response was a 403, and the status was right
 * there in the payload the screen discarded.
 *
 * Takes the query object rather than an error, because a refusal arrives in
 * two different shapes depending on how the client is configured:
 *
 * - ts-rest resolves non-2xx as DATA (`{ status, body }`), so a 403 leaves
 *   `isError` false and lands in `data.status` — this is what the blocks'
 *   own screens see;
 * - a client that throws on non-2xx puts it on the error instead.
 *
 * Both are checked, so a caller writes `isForbidden(list)` either way.
 */
export function isForbiddenBase(query: unknown): boolean {
  return hasStatus(query, 403);
}

/**
 * Is this query's failure a 404 — the thing asked for is not there?
 *
 * Same two shapes as `isForbidden`, and the same reason for taking the query
 * rather than the error. It also dodges a typing wrinkle worth knowing:
 * ts-rest resolves non-2xx as data at RUNTIME, but the query's `data` type
 * only carries the success responses, so `query.data?.status === 404` is a
 * compile error against a contract whose 404 is declared. Reading it through
 * `unknown` here is what makes the check expressible at all.
 *
 * A detail screen needs this separately from "still loading": a pruned or
 * mistyped id and a slow query are different answers, and a screen that
 * shows "Loading…" for ever on the first is lying about the second.
 */
export function isNotFoundBase(query: unknown): boolean {
  return hasStatus(query, 404);
}

function hasStatus(query: unknown, code: number): boolean {
  if (typeof query !== 'object' || query === null) return false;
  const { data, error } = query as { data?: unknown; error?: unknown };
  return statusOf(data) === code || statusOf(error) === code;
}

function statusOf(value: unknown): number | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const status = (value as { status?: unknown }).status;
  return typeof status === 'number' ? status : undefined;
}
