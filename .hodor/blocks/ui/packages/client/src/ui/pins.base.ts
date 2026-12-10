// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
//
// Which nav items a user has lifted to the top of their own rail.
//
// Kept apart from the shell that renders them, like `activeArea.ts` and the
// observability block's `quiet.ts`: this is the part with an opinion, and it
// should be readable and testable without a DOM in the room.

/**
 * What resolving a pin needs from a nav item, stated structurally.
 *
 * `NavItem` lives in AdminShell.base.tsx and AdminShell is what calls this,
 * so importing the type from there would be a cycle — and importing it the
 * other way is forbidden outright (only a .base module's paired extension may
 * import it). Same reasoning as `AreaLike` and `NavItemLike`.
 */
export interface PinnableItem {
  to: string;
  label: string;
}

/**
 * The user's pinned items, in the order they pinned them.
 *
 * Takes the ALREADY capability-filtered items and areas. That is what makes
 * the two failure modes stored pins guarantee disappear rather than need
 * handling:
 *
 * - a pin to a screen the actor may no longer open resolves against a set it
 *   is not in, so nothing renders — and the rail and the pinned region can
 *   never disagree about who may see what, because they read one list;
 * - a pin to a route that no longer exists resolves to nothing and is
 *   skipped, so a nav array can change under stored pins without leaving a
 *   link to nowhere.
 *
 * Neither leaves anything to clean up, which is why there is no cleanup here.
 */
export function resolvePinsBase<T extends PinnableItem>(
  items: T[],
  areas: { items: T[] }[],
  pins: string[],
): T[] {
  // First occurrence wins, so a route listed in two places resolves to the
  // one the nav declares first rather than to whichever the loop saw last.
  const byRoute = new Map<string, T>();
  for (const item of items) if (!byRoute.has(item.to)) byRoute.set(item.to, item);
  for (const area of areas) {
    for (const item of area.items) if (!byRoute.has(item.to)) byRoute.set(item.to, item);
  }

  const seen = new Set<string>();
  const resolved: T[] = [];
  for (const to of pins) {
    if (seen.has(to)) continue;
    const item = byRoute.get(to);
    if (!item) continue;
    seen.add(to);
    resolved.push(item);
  }
  return resolved;
}
