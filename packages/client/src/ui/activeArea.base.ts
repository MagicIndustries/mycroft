// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).

/**
 * The shape `resolveActiveArea` needs from an area, stated structurally
 * rather than imported.
 *
 * `NavArea` lives in AdminShell.base.tsx, and AdminShell is what calls this
 * resolver — importing the type from there would be a cycle, and importing
 * it the other way is forbidden outright (only a .base module's paired
 * extension may import it). A structural type costs nothing here and keeps
 * the resolver testable with two-line fixtures instead of whole nav trees.
 */
export interface AreaLike {
  id: string;
  /** An item with `tabs` owns every tab's route, not just the one its row
   *  points at — `/catalog-status` is the catalogue's even when the row
   *  says `/catalogue`. */
  items: { to: string; external?: boolean; tabs?: { to: string }[] }[];
  basePath?: string[];
}

/**
 * Which area owns this route?
 *
 * Derived from the location on every render rather than remembered, because
 * a deep link and a shared URL both have to land somewhere coherent, and an
 * area selection that only exists in state cannot do that. Nothing here is
 * persisted; the rail's own collapse flag remains the only stored nav bit.
 *
 * Longest prefix wins, so an area owning `/catalog/records` beats one owning
 * `/catalog` on `/catalog/records/12` — the more specific claim is the one
 * meant. Ties keep declaration order, which makes the answer stable rather
 * than dependent on object iteration.
 *
 * Returns null when nothing matches. That is a real and ordinary answer — a
 * profile screen with no rail entry belongs to no area — and the caller is
 * expected to hold its previous selection rather than snap to the first
 * area, so an unlisted screen does not silently relocate the user.
 */
export function resolveActiveAreaBase(areas: AreaLike[], pathname: string): string | null {
  let bestId: string | null = null;
  let bestScore = -1;
  for (const area of areas) {
    for (const candidate of candidatesOf(area)) {
      if (!matches(candidate, pathname)) continue;
      // Strictly greater, never equal: the first area to claim a given
      // prefix keeps it, so declaration order breaks ties.
      if (candidate.length > bestScore) {
        bestScore = candidate.length;
        bestId = area.id;
      }
    }
  }
  return bestId;
}

/** An area's routes: its items' targets (every tab's, for an item with
 *  tabs), plus any prefix it declared owning
 *  without giving it a rail entry (an audit screen reached only from a link
 *  inside the area, say). External items are skipped — they are a plain
 *  `<a href>` to somewhere outside this SPA, so there is no client route to
 *  compare a location against. */
function candidatesOf(area: AreaLike): string[] {
  const froms = area.items
    .filter((item) => !item.external)
    .flatMap((item) => [item.to, ...(item.tabs ?? []).map((tab) => tab.to)]);
  return area.basePath ? [...froms, ...area.basePath] : froms;
}

/**
 * Prefix matching on segment boundaries.
 *
 * `/post` must not match an area owning `/posts` — a bare `startsWith` says
 * it does, and the result is a rail that quietly switches areas on a route
 * that merely shares a spelling. `/` is exact-only for the same reason
 * inverted: as a prefix it claims every route in the app, which would make
 * whichever area holds a root item win everything.
 */
function matches(candidate: string, pathname: string): boolean {
  const route =
    candidate.length > 1 && candidate.endsWith('/') ? candidate.slice(0, -1) : candidate;
  if (route === '/') return pathname === '/';
  return pathname === route || pathname.startsWith(`${route}/`);
}
