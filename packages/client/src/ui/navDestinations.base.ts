// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { ComponentType } from 'react';

/**
 * What this module needs from a nav item, stated structurally.
 *
 * Same reasoning as `AreaLike` in activeArea.base.ts: `NavItem` lives in
 * AdminShell.base.tsx, AdminShell is what calls this, and the substitution
 * law forbids importing a .base module from anywhere but its own pair.
 */
export interface NavItemLike {
  to: string;
  label: string;
  icon?: ComponentType<{ className?: string }>;
  group?: string;
  external?: boolean;
  /** Synonyms, so "money", "pricing" and "shop" all find the same screen.
   *  Labels are chosen to read well in a rail, which is not the same job as
   *  being the word someone reaches for under time pressure. */
  keywords?: string[];
  /** Sub-screens (`NavItem.tabs`, already filtered). Each becomes its own
   *  destination, so the palette lands ON a tab rather than one click short
   *  of it. */
  tabs?: { to: string; label: string }[];
}

/** A place the palette can send you, with enough context to say where it
 *  lives. `area` and `group` are shown as secondary text so the palette
 *  teaches the map rather than routing around it. */
export interface Destination {
  to: string;
  label: string;
  area?: string;
  group?: string;
  external?: boolean;
  icon?: ComponentType<{ className?: string }>;
  /** Carried for MATCHING only — never rendered. A result row shows the
   *  label plus its area/group; showing the synonyms that found it would be
   *  noise at exactly the moment the user has already found what they
   *  wanted. */
  keywords?: string[];
}

/**
 * Flatten the rail's nav into the palette's list.
 *
 * Takes what the shell has ALREADY filtered, never the raw config. That is
 * the whole reason this is a function over given inputs rather than
 * something that reads the nav itself: one list, two views. A palette that
 * can advertise a screen the rail hides eventually will, and the divergence
 * lands as a 403 in someone's face.
 */
export function toDestinationsBase(
  items: NavItemLike[],
  areas: { label: string; items: NavItemLike[] }[],
): Destination[] {
  const out: Destination[] = items.flatMap((item) => asDestinations(item, undefined));
  for (const area of areas) {
    for (const item of area.items) out.push(...asDestinations(item, area.label));
  }
  return out;
}

/**
 * An item with tabs is its tabs, each shown under the item's own label as
 * its group (the palette shows "Area › Brickies") — so searching the item's name still
 * finds all of them (a container match), and searching a tab's name lands on
 * that tab. The row itself is not listed too: it points at the first tab,
 * so it would be that tab twice.
 */
function asDestinations(item: NavItemLike, area: string | undefined): Destination[] {
  if (item.tabs === undefined || item.tabs.length === 0) return [asDestination(item, area)];
  return item.tabs.map((tab) => ({
    ...asDestination(item, area),
    to: tab.to,
    label: tab.label,
    group: item.label,
  }));
}

function asDestination(item: NavItemLike, area: string | undefined): Destination {
  return {
    to: item.to,
    label: item.label,
    area,
    group: item.group,
    external: item.external,
    icon: item.icon,
    keywords: item.keywords,
  };
}

// Ranked buckets, best first. A label prefix is what someone typing a name
// they already know is aiming at, so it must beat a substring hit somewhere
// in the middle of a different label; both beat a keyword, which is a
// synonym rather than the thing's name; and the area/group name is last,
// because matching a container is a weaker claim than matching the screen.
const LABEL_PREFIX = 0;
const LABEL_SUBSTRING = 1;
const KEYWORD = 2;
const CONTAINER = 3;
const NO_MATCH = 4;

/**
 * Filter and rank destinations for a query.
 *
 * An empty (or whitespace-only) query returns everything in declaration
 * order — the palette opens showing the whole map, which is the one moment
 * it can teach someone what exists. Ranking is a stable sort, so equally
 * good matches keep the order the nav declared them in and the list does not
 * reshuffle under the arrow keys.
 */
export function filterDestinationsBase(all: Destination[], query: string): Destination[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') return [...all];
  return all
    .map((destination, index) => ({ destination, index, rank: rankOf(destination, needle) }))
    .filter((scored) => scored.rank !== NO_MATCH)
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((scored) => scored.destination);
}

function rankOf(destination: Destination, needle: string): number {
  const label = destination.label.toLowerCase();
  if (label.startsWith(needle)) return LABEL_PREFIX;
  if (label.includes(needle)) return LABEL_SUBSTRING;
  const keywords = destination.keywords ?? [];
  if (keywords.some((keyword) => keyword.toLowerCase().includes(needle))) return KEYWORD;
  const container = `${destination.area ?? ''} ${destination.group ?? ''}`.toLowerCase();
  if (container.includes(needle)) return CONTAINER;
  return NO_MATCH;
}
