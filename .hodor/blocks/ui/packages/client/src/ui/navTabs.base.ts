// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
//
// A destination's sub-screens (registry .scratch/app-shell-components/08).
//
// Areas gave the rail a tier ABOVE the item. This is the tier below it: one
// rail row standing for several screens, shown as a strip of tabs at the top
// of each of them. Without it every sub-screen is a row of its own, and the
// rail grows with every capability a person holds — so a superuser's rail is
// the longest in the building, exactly backwards.
//
// Kept apart from the shell, like `activeArea.ts` and `pins.ts`: this is the
// part with an opinion, and it should be testable without a DOM.

/** One sub-screen. `cap` works exactly as `NavItem.cap` does. */
export interface NavTabLike {
  to: string;
  label: string;
  cap?: string;
}

/**
 * What resolving tabs needs from a nav item, stated structurally — same
 * reasoning as `AreaLike` and `NavItemLike`: `NavItem` lives in
 * AdminShell.base.tsx, which is what calls this.
 */
export interface TabbedItemLike {
  to: string;
  label: string;
  tabs?: NavTabLike[];
}

/**
 * An item as the actor gets it: its tabs reduced to those `can` allows, and
 * — when it has tabs — pointed at the first of them. Returns null for an item
 * whose every tab filtered out: a row that opens onto nothing is the same
 * small lie as an empty group.
 *
 * `can` undefined means "not filtering" (no `can` prop, or the actor is
 * still loading — see `capsPending`), and every tab survives.
 *
 * The item's own `to` is ignored once it has tabs. A row has to land on a
 * screen the actor can open, and only the tabs know which those are.
 */
export function resolveTabbedItemBase<T extends TabbedItemLike>(
  item: T,
  can: ((cap: string) => boolean) | undefined,
): T | null {
  if (item.tabs === undefined) return item;
  const tabs = can ? item.tabs.filter((tab) => tab.cap === undefined || can(tab.cap)) : item.tabs;
  const first = tabs[0];
  if (first === undefined) return null;
  return { ...item, to: first.to, tabs };
}

/** Prefix ownership on segment boundaries: `/brickies` owns `/brickies/42`
 *  but not `/brickiesx`. A trailing slash on the tab is ignored. */
export function ownsRouteBase(to: string, pathname: string): boolean {
  const route = to.length > 1 && to.endsWith('/') ? to.slice(0, -1) : to;
  if (route === '/') return pathname === '/';
  return pathname === route || pathname.startsWith(`${route}/`);
}

/**
 * The strip for a route: the item one of whose tabs owns `pathname`, and
 * which tab that is.
 *
 * The longest owning tab wins, so `/brickies/exports` resolves to Exports
 * rather than to Browse (`/brickies`), while a detail screen like
 * `/brickies/42` still sits under Browse. Ties keep declaration order.
 *
 * Null when no item's tabs claim the route, AND when the winning item has
 * fewer than two tabs: a strip of one is furniture, and for an actor who can
 * open only one sub-screen the row simply goes straight to it.
 */
export function resolveTabStripBase<T extends TabbedItemLike>(
  items: T[],
  pathname: string,
): { item: T; current: string } | null {
  let best: { item: T; current: string } | null = null;
  for (const item of items) {
    for (const tab of item.tabs ?? []) {
      if (!ownsRouteBase(tab.to, pathname)) continue;
      if (best === null || tab.to.length > best.current.length) {
        best = { item, current: tab.to };
      }
    }
  }
  return best !== null && (best.item.tabs?.length ?? 0) > 1 ? best : null;
}

/** Whether a tabbed item's row is lit: on any of its tabs, and on routes
 *  beneath them. */
export function tabbedItemActiveBase(item: TabbedItemLike, pathname: string): boolean {
  return (item.tabs ?? []).some((tab) => ownsRouteBase(tab.to, pathname));
}
