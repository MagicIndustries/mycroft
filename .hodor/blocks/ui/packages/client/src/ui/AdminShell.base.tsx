// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { createContext, useContext, useEffect, useId, useMemo, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { ChevronDown, PanelLeftClose, PanelLeftOpen, Pin, PinOff, Search } from 'lucide-react';
import { cn } from '../lib/utils.js';
import { resolveActiveArea } from './activeArea.js';
import { useAdminPins } from './adminPins.store.js';
import { resolvePins } from './pins.js';
import { CommandPalette } from './CommandPalette.js';
import { toDestinations } from './navDestinations.js';
import { useAdminNav } from './adminNav.store.js';
import { useAdminNavGroups } from './adminNavGroups.store.js';
import { ownsRoute, resolveTabStrip, resolveTabbedItem, tabbedItemActive } from './navTabs.js';
import { HodorLogo } from './HodorLogo.js';

export interface NavItem {
  to: string;
  label: string;
  /** A lucide-style icon component (`className` prop, 24x24 viewBox).
   *  Optional — an item with no icon falls back to its label's first
   *  letter when the rail is collapsed, so it stays clickable/identifiable
   *  either way. */
  icon?: ComponentType<{ className?: string }>;
  /** Clusters this item under a labeled, independently-collapsible section
   *  — list group members adjacent in `items` to get one section, not
   *  scattered ones. Items with no group render ungrouped, above any
   *  grouped section, as a flat list with no header. Section headers are
   *  text + a chevron, so they're hidden when the rail is collapsed (no
   *  room) — a divider marks each group boundary instead, and every item
   *  shows regardless of that section's own collapsed state (nothing to
   *  toggle when there's no room for the toggle itself). */
  group?: string;
  /** Passed straight through to `NavLink`'s own `end` prop — exact-match
   *  only, don't also light up for a nested route (react-router's own
   *  default is `false`; this component's own default is `true`, since
   *  most real nav items here are leaf routes with no children of their
   *  own). Set `false` for an item whose own sub-routes should keep it
   *  highlighted too. Ignored when `external` is set. */
  end?: boolean;
  /** Hidden unless the actor holds this capability — see AdminShell's `can`.
   *  UX only: the route guard and the server's own check are the
   *  enforcement, and a nav that lies about what exists is a support
   *  question, not a security boundary. An item with no `cap` always
   *  renders, so adding this changed nothing for existing apps. */
  cap?: string;
  /** A count (or short string) shown after the label — for a screen holding
   *  something that needs attention, e.g. the role admin's tally of declared
   *  capabilities held by no role. Zero, empty and undefined all render
   *  nothing: a badge showing "0" is a permanent piece of furniture that
   *  stops being read, which defeats the point of having one. When the rail
   *  is collapsed there is no room for a number, so it renders as a dot —
   *  still a signal, no longer a claim about how many. */
  badge?: number | string;
  /** Synonyms the command palette should match, beyond the label itself —
   *  "money" and "pricing" finding the Shop screen, say. Never rendered:
   *  they exist to be typed, and showing the synonym that found a result is
   *  noise at the moment the user has already found it. Ignored entirely
   *  unless the shell's `palette` is on. */
  keywords?: string[];
  /** A real navigation (page load, not a client-side route) — a plain
   *  `<a href>` instead of `<NavLink>`, for a destination outside this
   *  SPA (a static docs site, a different app entirely). No active-state
   *  styling, since react-router has no route to compare against. */
  external?: boolean;
  /**
   * This destination's sub-screens, in the order shown. The rail gets ONE row
   * for all of them, lit on any tab and on the routes beneath them, and the
   * shell renders a strip of the tabs above the page on each one.
   *
   * With tabs set, the item's own `to` and `end` are ignored: the row points
   * at the first tab the actor can open (`can` applies per tab, through each
   * tab's `cap`), and disappears when they can open none. The strip is not
   * rendered when fewer than two tabs survive — a strip of one is furniture.
   * In the palette each tab is its own destination, shown under this item's
   * label. Pins are still per row, not per tab.
   */
  tabs?: NavTab[];
}

/** One sub-screen of a `NavItem` — see `NavItem.tabs`. */
export interface NavTab {
  to: string;
  label: string;
  /** Hidden unless the actor holds this — same UX-only status as
   *  `NavItem.cap`. */
  cap?: string;
}

/**
 * The tier above the item: a domain of the app.
 *
 * A one-tier rail's height is a direct function of how many screens the app
 * has, so every new domain adds its rows to every user's sidebar, for good.
 * That is fine at ten screens and wrong at fifty. An area adds ONE icon to
 * the far-left strip instead of N rows, and everything else grows inside it,
 * where the list is already contextually narrow.
 *
 * Opt-in and purely additive: an app that passes only `items` renders exactly
 * what it rendered before areas existed, which is the right shape for most
 * apps and is covered by its own tests.
 *
 * Capability filtering does NOT solve the same problem and is not an
 * alternative to this — a superuser holds every capability by definition, so
 * filtering returns the full set for exactly the person facing the worst
 * version of it. Gating is a correctness fix; this is a scale fix.
 */
export interface NavArea {
  /** Stable identity for selection. Not shown, and not a route. */
  id: string;
  label: string;
  /** Shown before the label in the header. Optional and with no fallback
   *  needed: unlike a narrow strip, the header has room for the name, so an
   *  icon-less area is complete as it stands. */
  icon?: ComponentType<{ className?: string }>;
  items: NavItem[];
  /** Hidden unless the actor holds this, on top of each item's own `cap`.
   *  Same UX-only status as `NavItem.cap` — the route guard and the server's
   *  check are the enforcement. */
  cap?: string;
  /** Route prefixes this area owns that have no rail entry of their own — an
   *  audit screen reached only from a link inside the area, say. Without
   *  this, standing on such a route resolves to no area at all and the strip
   *  simply holds whatever was selected before. */
  basePath?: string[];
}

// Wide enough that the longest known nav label at this indent depth
// (emagineer-core hub's "Image Analysis History", under a group, at
// font-medium when active) still renders on one line — measured against
// the built CSS at 251px minimum; w-60 (240px) wrapped it, w-64 (256px)
// doesn't. If a future app's label is longer still, bump this again
// rather than truncating — a rail wide enough for its own content beats
// an ellipsis.
// Five is enough for the two or three screens someone actually lives in,
// and short enough that the pinned region cannot become a second unbounded
// rail — which is the problem areas exist to solve, recreated one tier up.
// At the cap the pin control is DISABLED rather than evicting the oldest:
// silently dropping a pin someone deliberately made is a small betrayal that
// stops people trusting the feature.
const PIN_LIMIT = 5;
const PIN_LIMIT_REASON = `Pinned limit reached (${PIN_LIMIT}) — unpin one first`;
/** The synthesised group pinned items render under. */
const PINNED_GROUP = 'Pinned';

const EXPANDED_WIDTH = 'w-64';
const COLLAPSED_WIDTH = 'w-16';

/**
 * A routed page opts out of the default max-width column (e.g. the
 * page-builder editor, which wants the full content pane) by calling this
 * — unsets itself back to 'normal' on unmount, so navigating away from a
 * full-width screen doesn't leave the next one stuck wide.
 */
const AdminContentWidthContext = createContext<(width: 'normal' | 'full') => void>(() => {});

export function useAdminContentWidth(width: 'normal' | 'full') {
  const setWidth = useContext(AdminContentWidthContext);
  useEffect(() => {
    setWidth(width);
    return () => setWidth('normal');
  }, [width, setWidth]);
}

/** A contiguous run of same-`group` items — `items` grouped without
 *  reordering, the same "adjacent items share one section" rule the
 *  boundary-detection logic always used, just materialized once instead
 *  of re-derived by looking at the previous array index on every item. */
function groupRuns(items: NavItem[]): { group: string | undefined; items: NavItem[] }[] {
  const runs: { group: string | undefined; items: NavItem[] }[] = [];
  for (const item of items) {
    const last = runs[runs.length - 1];
    if (last && last.group === item.group) {
      last.items.push(item);
    } else {
      runs.push({ group: item.group, items: [item] });
    }
  }
  return runs;
}

function NavIcon({
  item,
  showIcons,
  collapsed,
  className,
}: {
  item: NavItem;
  showIcons: boolean;
  collapsed: boolean;
  /** Extra classes merged onto the icon (or its collapsed-state fallback
   *  letter) only — never the label next to it. The grouped-items render
   *  branch uses this to visually pull the icon back toward the group
   *  header's own (shallower) indent via `relative` + a negative `left`,
   *  which only offsets paint, not layout — the label's own position is
   *  untouched, so indenting items further under their header doesn't
   *  also push labels out. */
  className?: string;
}) {
  if (!showIcons) return null;
  const Icon = item.icon;
  if (Icon) return <Icon className={cn('size-4 shrink-0', className)} />;
  if (!collapsed) return null;
  return (
    <span
      className={cn(
        'flex size-4 shrink-0 items-center justify-center text-xs font-semibold',
        className,
      )}
    >
      {item.label.charAt(0).toUpperCase()}
    </span>
  );
}

/** `item.external` picks a plain `<a href>` over `NavLink` — everything
 *  else (icon, label, collapsed-state title) renders identically either
 *  way; only `className`'s active-state styling needs a route to compare
 *  against, so the caller supplies it pre-resolved for the external case. */
function NavItemLink({
  item,
  showIcons,
  collapsed,
  className,
  iconClassName,
  active,
}: {
  item: NavItem;
  showIcons: boolean;
  collapsed: boolean;
  className: string | ((props: { isActive: boolean }) => string);
  /** See `NavIcon`'s own `className` doc — merged onto the icon only. */
  iconClassName?: string;
  /** Whether the row is current, decided by the caller instead of by
   *  `NavLink` — for an item with tabs, whose row must be lit on every tab,
   *  not only on the route it happens to point at. */
  active?: boolean;
}) {
  const badge = item.badge === 0 || item.badge === '' ? undefined : item.badge;
  const content = (
    <>
      <NavIcon item={item} showIcons={showIcons} collapsed={collapsed} className={iconClassName} />
      {!collapsed ? <span>{item.label}</span> : null}
      {badge !== undefined ? (
        collapsed ? (
          <span
            aria-hidden="true"
            className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-primary"
          />
        ) : (
          <span className="ml-auto rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
            {badge}
          </span>
        )
      ) : null}
    </>
  );
  if (item.external) {
    return (
      <a
        href={item.to}
        title={collapsed ? item.label : undefined}
        className={typeof className === 'function' ? className({ isActive: false }) : className}
      >
        {content}
      </a>
    );
  }
  if (active !== undefined) {
    return (
      <Link
        to={item.to}
        aria-current={active ? 'page' : undefined}
        title={collapsed ? item.label : undefined}
        className={typeof className === 'function' ? className({ isActive: active }) : className}
      >
        {content}
      </Link>
    );
  }
  return (
    <NavLink
      to={item.to}
      end={item.end ?? true}
      title={collapsed ? item.label : undefined}
      className={className}
    >
      {content}
    </NavLink>
  );
}

/**
 * A rail row that can be pinned: the link, and a pin control BESIDE it.
 *
 * Beside, not inside. A button nested in an anchor is invalid HTML and gives
 * a keyboard user one target where there are two actions — so a pinnable row
 * needs this wrapper, and an app that never asked for pinning must not get
 * it. That is why `pinnable` gates the wrapper and not just the button.
 */
function PinnableRow({
  item,
  pinned,
  disabled,
  onToggle,
  children,
}: {
  item: NavItem;
  pinned: boolean;
  disabled: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const action = pinned ? 'Unpin' : 'Pin';
  const reasonId = useId();
  return (
    <div className="group/pin flex items-center">
      <div className="min-w-0 flex-1">{children}</div>
      <button
        type="button"
        // Names the item, not just the action: "Pin" alone is useless to
        // someone moving through a rail of twelve identical buttons.
        aria-label={`${action} ${item.label}`}
        title={disabled ? PIN_LIMIT_REASON : `${action} ${item.label}`}
        // `aria-disabled`, never `disabled`: a natively disabled button leaves
        // the tab order, so a keyboard user at the cap would skip every pin
        // control and never learn why pinning stopped — and `title` alone only
        // reaches a mouse. Focusable, it announces the reason below instead.
        aria-disabled={disabled || undefined}
        aria-describedby={disabled ? reasonId : undefined}
        onClick={disabled ? undefined : onToggle}
        className={cn(
          'mr-1 shrink-0 rounded-md p-1 text-muted-foreground transition-opacity hover:bg-secondary hover:text-foreground',
          // Visible on hover or keyboard focus; a pin that only appears on
          // hover is unreachable without a mouse.
          'opacity-0 focus-visible:opacity-100 group-hover/pin:opacity-100',
          pinned && 'opacity-100',
          disabled &&
            'cursor-not-allowed opacity-40 hover:bg-transparent hover:text-muted-foreground group-hover/pin:opacity-40',
        )}
      >
        {pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
      </button>
      {disabled && (
        <span id={reasonId} className="sr-only">
          {PIN_LIMIT_REASON}
        </span>
      )}
    </div>
  );
}

/**
 * The admin frame: a sticky full-width header (brand on the left, extra
 * content — theme switcher, user menu — on the right) over a nav rail and
 * the routed page, on the shadcn tokens. Header and rail don't scroll with
 * the content pane (each of the three regions scrolls independently —
 * matches emagineer-hub's AppShell pattern: flex-column outer frame,
 * flex-row body with each side owning its own overflow, rather than
 * fixed-positioning the rail). The rail is collapsible as a whole (its own
 * toggle lives in its own top-right corner, not the header) — collapsed,
 * it narrows to an icon-only strip. Items can carry an optional `group`
 * label (NavItem.group) to cluster related links under their OWN
 * independently-collapsible section (originally emagineer-hub's own
 * per-section accordion pattern, generalized here — see NavItem.group's
 * own doc comment). Owned code — grow `items` as models and blocks arrive.
 */
export function AdminShellBase({
  items = [],
  areas,
  header,
  children,
  showIcons = true,
  brand,
  defaultCollapsedGroups,
  can,
  capsPending = false,
  palette = false,
  pinnable = false,
  pins,
  onPinsChange,
  dock,
}: {
  /** With `areas` set these become PINNED items: they render at the top of
   *  the inner panel in every area, which is where a Dashboard row belongs —
   *  it answers to no single domain. Without areas this is the whole rail,
   *  exactly as before. */
  items?: NavItem[];
  /** The outer tier. Omit it (the default) and nothing about the rail
   *  changes — no strip, no wrapper, no extra landmark. See NavArea. */
  areas?: NavArea[];
  /** Extra content in the header's right-hand side (theme switcher, user
   *  menu, env badge, …) — see UserMenu for a ready-made avatar/sign-out
   *  menu to drop in here. */
  header?: ReactNode;
  children: ReactNode;
  /** Default: on. A single per-app switch — see AdminShell.tsx, the owned
   *  wrapper this base is paired with, to change the app-wide default
   *  instead of passing this at every call site. */
  showIcons?: boolean;
  /** The header's left-hand content — your real logo/wordmark. Defaults to
   *  the hodor mascot (`HodorLogo`) + a placeholder label; every real app
   *  should set this to its own brand (typically once, in the owned
   *  AdminShell.tsx wrapper this base is paired with, the same way
   *  SHOW_NAV_ICONS is a single app-wide default there rather than passed
   *  at every call site). */
  brand?: ReactNode;
  /** Group names (`NavItem.group`) that start collapsed for someone who has
   *  never touched them. Default: every section starts expanded.
   *
   *  Folding a group, or opening one, is remembered per browser
   *  (`adminNavGroups.store.ts`), the same way the rail's own collapse and
   *  the pins are; this list is only the starting state for a group the
   *  person has expressed no preference about.
   *
   *  Whatever the default or the stored state says, a group holding the row
   *  for the CURRENT route renders open — on arrival and after any later
   *  navigation into it — so the rail never hides where you are. Folding it
   *  by hand while you are there still works, and is remembered. */
  defaultCollapsedGroups?: string[];
  /**
   * Whether the signed-in actor holds a capability. Items whose `cap` this
   * returns false for are not rendered at all — absent, not disabled: a
   * greyed entry still advertises something unobtainable, and there is
   * nothing useful an actor can do with the knowledge that a screen exists.
   *
   * A PROP rather than a hook call, because this block depends on `template`
   * and nothing else — the same reason `UserMenu` takes `onSignOut` instead
   * of reaching for an auth store. Wire it from the identity block:
   * `can={(cap) => actor?.can(cap) ?? false}`. Omit it and nothing filters.
   */
  can?: (cap: string) => boolean;
  /**
   * True while the actor is still being fetched. The rail renders UNFILTERED
   * until it clears, on purpose: `can` answers false for everything before
   * `/auth/me` resolves, so filtering during that window empties the whole
   * rail and then pops it back in on every page load — a worse daily
   * experience than the bug the filtering fixes. Showing a link a moment
   * early costs a 403 at worst, which the route guard already handles.
   */
  capsPending?: boolean;
  /**
   * Opt into the ⌘K command palette: a header affordance, the global
   * shortcut, and the overlay itself. Default off, so an app that has not
   * asked for it is unchanged — no button, no key binding, no extra DOM.
   *
   * The palette is fed the SAME already-filtered structure the rail renders,
   * which is the point: one list, two views. A palette that could advertise
   * a screen the rail hides eventually would, and the divergence lands as a
   * 403 in someone's face.
   *
   * It complements areas rather than substituting for them — you cannot
   * search for a screen you do not know exists, so the palette is the wrong
   * tool for discovery and the best one for traversal.
   */
  palette?: boolean;
  /**
   * Let a USER lift items to the top of their own rail.
   *
   * The shell already had pinning, but only the author could do it — bare
   * `items` render above the area's own, and which those are is baked into
   * the nav array, so everyone gets the same set. Which three screens a
   * person opens twenty times a day is a fact about the person.
   *
   * Off by default, and off means no pin controls and no wrapper markup: a
   * pin button cannot live inside `NavLink` (nested interactive elements are
   * invalid and break keyboard semantics), so a pinnable row needs a wrapper
   * an app that never asked for pinning should not get.
   */
  pinnable?: boolean;
  /**
   * The pinned routes, in pin order — supply this WITH `onPinsChange` to own
   * storage yourself.
   *
   * Omit both and the shell persists to localStorage (`adminPins.store.ts`),
   * which is per-browser: pins do not follow a person to a second machine,
   * and two people sharing a device share pins. An app with a user-preference
   * model passes it here instead and gets pins that follow the person, with
   * nothing in this block changing. Same shape as `can` and `onSignOut`.
   */
  pins?: string[];
  /** Called with the next pin list. Required for `pins` to do anything. */
  onPinsChange?: (pins: string[]) => void;
  /**
   * A panel that stays beside the page: an assistant chat, an activity or
   * comments panel, a record inspector, a help drawer. Rendered as an
   * `<aside>` after `<main>`, in the same row — so the page NARROWS rather
   * than being covered, the panel keeps its own scroll position, and it
   * survives navigation because it lives in the shell rather than in a route.
   *
   * The app owns everything about whether it shows: pass `undefined` to hide
   * it, and nothing is rendered at all. Omit it and the markup is exactly
   * what it was before this existed.
   *
   * Width is the content's own: give the panel a width class (`w-96`, say).
   * The shell imposes none, because the right one depends on what is in it.
   * Narrow viewports are likewise the app's call — it already decides when
   * the panel shows, and can decide not to below a breakpoint.
   *
   * A normal-width page re-centres in the space that remains, and the rail
   * is left alone; collapsing it to make room is the app's call too.
   */
  dock?: {
    /** The landmark's accessible name ("Assistant", "Activity"), so the
     *  panel is reachable by landmark navigation and distinguishable from
     *  the rail. Required: an unnamed `<aside>` is announced as just
     *  "complementary". */
    label: string;
    content: ReactNode;
  };
}) {
  const collapsed = useAdminNav((s) => s.collapsed);
  const setCollapsed = useAdminNav((s) => s.setCollapsed);
  const { pathname, key: visit } = useLocation();
  const [contentWidth, setContentWidth] = useState<'normal' | 'full'>('normal');
  const railWidth = collapsed ? COLLAPSED_WIDTH : EXPANDED_WIDTH;
  const filtering = can !== undefined && !capsPending;
  // Filter BEFORE grouping, so a group whose every item is filtered out
  // never becomes a run and renders no heading — an empty "Catalog" section
  // is its own small lie.
  //
  // An item with `tabs` is resolved here too — its tabs reduced to the ones
  // `can` allows, and its row pointed at the first of those — so the rail,
  // the palette, the pins and the strip all read one already-filtered list.
  const visible = useMemo(() => {
    const allowed = filtering ? can : undefined;
    return items
      .filter((item) => !filtering || item.cap === undefined || can(item.cap))
      .map((item) => resolveTabbedItem(item, allowed))
      .filter((item): item is NavItem => item !== null);
  }, [items, can, filtering]);
  // Same rule one tier up: an area is filtered by its OWN cap and then
  // dropped if nothing survived inside it. An area rendered merely to hold a
  // heading is the same small lie as an empty group, and with `can` in play
  // an area can legitimately empty out per-actor.
  const visibleAreas = useMemo(() => {
    if (!areas) return [];
    const allowed = filtering ? can : undefined;
    return areas
      .filter((area) => !filtering || area.cap === undefined || can(area.cap))
      .map((area) => ({
        ...area,
        items: area.items
          .filter((item) => !filtering || item.cap === undefined || can(item.cap))
          .map((item) => resolveTabbedItem(item, allowed))
          .filter((item): item is NavItem => item !== null),
      }))
      .filter((area) => area.items.length > 0);
  }, [areas, can, filtering]);
  const hasAreas = visibleAreas.length > 0;

  // Which area the CURRENT ROUTE belongs to — null for a screen no area
  // claims, which is an ordinary answer (a profile page with no rail entry).
  const routeArea = useMemo(
    () => resolveActiveArea(visibleAreas, pathname),
    [visibleAreas, pathname],
  );
  // Seeded from the route rather than defaulted and corrected in an effect:
  // a deep link must select its area on the FIRST paint, not flash the first
  // area and then jump.
  const [picked, setPicked] = useState<string | null>(routeArea);
  // The route wins whenever it has an opinion, so navigating always moves the
  // strip. It has no opinion on an unlisted screen, and then `picked` simply
  // stands — which is what stops such a screen relocating the user.
  useEffect(() => {
    if (routeArea !== null) setPicked(routeArea);
  }, [routeArea]);
  const selectedArea = visibleAreas.find((area) => area.id === picked) ?? visibleAreas[0] ?? null;

  const storedPins = useAdminPins((state) => state.pins);
  const setStoredPins = useAdminPins((state) => state.setPins);
  // Controlled only when the app supplies BOTH halves. `pins` without a
  // change handler would render a list nobody can alter, which is a worse
  // answer than ignoring it.
  const controlled = pins !== undefined && onPinsChange !== undefined;
  const activePins = controlled ? pins : storedPins;
  const commitPins = controlled ? onPinsChange : setStoredPins;
  // Items the AUTHOR already pinned — bare `items` alongside `areas`, which
  // render above every area for everyone. Offering to pin one of those spends
  // a slot from a set of five to duplicate a row that is already permanently
  // on screen, which is all cost and no gain.
  //
  // Only when there ARE areas: without them `items` is simply the whole rail,
  // and a one-tier app must still be able to pin.
  const authorPinned = useMemo(
    () => new Set(hasAreas ? visible.map((item) => item.to) : []),
    [hasAreas, visible],
  );
  // Resolved against the ALREADY capability-filtered sets, so the rail and
  // the pinned region cannot disagree about who may see what — and a pin to
  // a screen the actor lost, or to a route that no longer exists, simply
  // resolves to nothing. See pins.base.ts.
  const pinnedItems = useMemo(
    () =>
      pinnable
        ? resolvePins(visible, visibleAreas, activePins).filter(
            // A pin to something the author has since pinned for everyone
            // resolves to nothing, exactly like a pin to a deleted route.
            // Rendering it would put a second copy of an always-visible row
            // in the user's own five slots — and, because such an item
            // carries no pin control, one they could never remove.
            (item) => !authorPinned.has(item.to),
          )
        : [],
    [pinnable, visible, visibleAreas, activePins, authorPinned],
  );
  const atPinLimit = pinnedItems.length >= PIN_LIMIT;
  const isPinned = (to: string) => pinnedItems.some((item) => item.to === to);
  const togglePin = (to: string) => {
    if (isPinned(to)) commitPins(activePins.filter((pin) => pin !== to));
    else if (!atPinLimit) commitPins([...activePins, to]);
  };

  // Pinned items become their own `group` run, so the section header, the
  // collapsed-rail divider and the icon fallback all come from machinery that
  // already exists. The cost, stated where someone will read it: a pinned
  // item shows as "Pinned" rather than under its original group while it is
  // up there. Its home copy keeps the real group — pinning COPIES, it never
  // moves, so the app's own structure stays true.
  const pinnedRun = useMemo(
    () => pinnedItems.map((item) => ({ ...item, group: PINNED_GROUP })),
    [pinnedItems],
  );
  // Where the pinned run goes. With areas, `visible` is exactly the author's
  // pinned set, so user pins follow it. Without areas, `visible` is the WHOLE
  // rail — appending put the pins under the last group, the bottom of the
  // rail, which is the opposite of pinning. The one-tier equivalent of the
  // author's set is the leading run of ungrouped items (a Dashboard above
  // "Content" and "Admin"), so user pins go after that and before the first
  // group. A rail with no groups at all has no such run to sit under: the
  // pins go first.
  const panelItems = useMemo(() => {
    if (hasAreas) {
      return selectedArea
        ? [...visible, ...pinnedRun, ...selectedArea.items]
        : [...visible, ...pinnedRun];
    }
    const firstGrouped = visible.findIndex((item) => item.group !== undefined);
    const split = firstGrouped === -1 ? 0 : firstGrouped;
    return [...visible.slice(0, split), ...pinnedRun, ...visible.slice(split)];
  }, [hasAreas, selectedArea, visible, pinnedRun]);
  const runs = useMemo(() => groupRuns(panelItems), [panelItems]);

  // Whether a row is lit, by the same rule its link uses — so "the group
  // holding the current row" means the row a person can actually see lit.
  const isActive = (item: NavItem) => {
    if (item.external) return false;
    if (item.tabs !== undefined) return tabbedItemActive(item, pathname);
    return (item.end ?? true) ? pathname === item.to : ownsRoute(item.to, pathname);
  };
  // Groups that hold the current row. Derived from the route on every render,
  // not set in an effect, so arriving on a deep link paints the group open on
  // the FIRST frame rather than folded-then-open.
  const activeGroups = new Set(
    panelItems.flatMap((item) => (item.group !== undefined && isActive(item) ? [item.group] : [])),
  );
  const storedFolding = useAdminNavGroups((state) => state.folded);
  const setStoredFolding = useAdminNavGroups((state) => state.setFolded);
  // Groups the person folded BY HAND during this visit to the route. Keyed to
  // the router's per-navigation `key`, not the path: leaving and coming back
  // to the same path is a new arrival, and opens the group again.
  const [handFolded, setHandFolded] = useState<{ at: string; groups: string[] }>({
    at: visit,
    groups: [],
  });
  const isGroupCollapsed = (group: string) => {
    if (
      activeGroups.has(group) &&
      !(handFolded.at === visit && handFolded.groups.includes(group))
    ) {
      return false;
    }
    return storedFolding[group] ?? (defaultCollapsedGroups ?? []).includes(group);
  };
  const toggleGroup = (group: string) => {
    const fold = !isGroupCollapsed(group);
    setStoredFolding(group, fold);
    if (activeGroups.has(group)) {
      const already = handFolded.at === visit ? handFolded.groups : [];
      setHandFolded({
        at: visit,
        groups: fold ? [...already, group] : already.filter((g) => g !== group),
      });
    }
  };

  /**
   * The wrapper, or nothing at all.
   *
   * When `pinnable` is off this returns the child untouched — no wrapper
   * element, no button, no class — so a rail that never asked for pinning is
   * byte-identical to what it rendered before this existed. A test holds that
   * line, because it is the whole reason the wrapper is conditional.
   */
  const MaybePinnable = ({ item, children }: { item: NavItem; children: ReactNode }) => {
    if (!pinnable || authorPinned.has(item.to)) return <>{children}</>;
    const pinned = isPinned(item.to);
    return (
      <PinnableRow
        item={item}
        pinned={pinned}
        disabled={!pinned && atPinLimit}
        onToggle={() => togglePin(item.to)}
      >
        {children}
      </PinnableRow>
    );
  };

  const navigate = useNavigate();
  const [paletteOpen, setPaletteOpen] = useState(false);
  // Built from the same `visible`/`visibleAreas` the rail renders, never
  // from the raw props — see the `palette` prop's own note.
  const destinations = useMemo(
    () => (palette ? toDestinations(visible, visibleAreas) : []),
    [palette, visible, visibleAreas],
  );
  // The strip for the current route, from every visible item — not only the
  // selected area's, so a tab reached by the palette or a link still gets
  // its strip even if the area selection has not caught up.
  const tabStrip = useMemo(
    () => resolveTabStrip([...visible, ...visibleAreas.flatMap((area) => area.items)], pathname),
    [visible, visibleAreas, pathname],
  );

  useEffect(() => {
    if (!palette) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey)) return;
      // ⌘K is a real shortcut inside a text field (and a link shortcut in
      // several editors). Stealing it there would make the palette hostile
      // to the ordinary act of writing something.
      const active = document.activeElement;
      if (active instanceof HTMLElement) {
        const tag = active.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active.isContentEditable) {
          return;
        }
      }
      event.preventDefault();
      setPaletteOpen(true);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [palette]);

  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between border-b border-border bg-background px-4">
        {brand ?? (
          <span className="inline-flex items-center gap-2 text-lg font-semibold tracking-tight">
            <HodorLogo className="h-8 w-auto" />
            hodor-app
          </span>
        )}
        {hasAreas ? (
          // Primary navigation, so it sits beside the brand rather than in a
          // column of its own: an area is a place in the app, and the header
          // is where a person looks for "where am I / where else can I go".
          // It also means the map stays visible when the rail collapses,
          // which a left-hand strip only managed by refusing to collapse.
          //
          // min-w-0 with the scroller: a long area list must scroll rather
          // than squeeze the brand or the right-hand cluster off the header.
          <nav
            aria-label="Areas"
            // The left margin lives here rather than as a `gap` on the
            // header, so an app with no areas keeps byte-identical header
            // markup.
            className="ml-6 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
          >
            {visibleAreas.map((area) => {
              const AreaIcon = area.icon;
              const isSelected = selectedArea?.id === area.id;
              return (
                <button
                  key={area.id}
                  type="button"
                  // Programmatic, not colour alone — the selected area has to
                  // be reported to a screen reader too.
                  aria-current={isSelected ? 'true' : undefined}
                  onClick={() => setPicked(area.id)}
                  className={cn(
                    'flex shrink-0 items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                    isSelected
                      ? 'bg-secondary text-secondary-foreground'
                      : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                  )}
                >
                  {AreaIcon ? <AreaIcon className="size-4 shrink-0" /> : null}
                  {area.label}
                </button>
              );
            })}
          </nav>
        ) : null}
        {/* Rendered only when there is something to put in it: an app
            with no palette and no header content keeps the markup it
            had before either existed. */}
        {palette || header ? (
          <div className="flex shrink-0 items-center gap-3">
            {palette ? (
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <Search className="size-4" />
                <span className="hidden sm:inline">Search</span>
                {/* The shortcut is shown, not documented. A binding only the
                  author knows is not a feature anyone else has. */}
                <kbd className="rounded border border-border px-1 text-[10px] font-medium">⌘K</kbd>
              </button>
            ) : null}
            {header}
          </div>
        ) : null}
      </header>
      <div className="flex flex-1 overflow-hidden">
        <nav
          // Labelled only when there IS a second landmark to be distinguished
          // from. Labelling it unconditionally would change the DOM of every
          // app that never asked for areas.
          aria-label={hasAreas ? selectedArea?.label : undefined}
          className={cn(
            'flex shrink-0 flex-col gap-1 overflow-y-auto border-r border-border p-2 transition-[width] duration-150',
            railWidth,
            !collapsed && 'p-4',
          )}
        >
          <div className="flex justify-end pb-1">
            <button
              type="button"
              aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
              title={collapsed ? 'Expand navigation' : 'Collapse navigation'}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary"
              onClick={() => setCollapsed(!collapsed)}
            >
              {collapsed ? (
                <PanelLeftOpen className="size-5" />
              ) : (
                <PanelLeftClose className="size-5" />
              )}
            </button>
          </div>
          {runs.map((run, runIndex) => {
            // Ungrouped: the original flat treatment, unchanged — no
            // header, no <ul>, each item just a rounded pill-style link
            // (SchemaForm-catalog convention, distinct from grouped
            // items' own left-border-accent style below).
            if (run.group === undefined) {
              return run.items.map((item) => (
                <MaybePinnable key={item.to} item={item}>
                  <NavItemLink
                    item={item}
                    showIcons={showIcons}
                    collapsed={collapsed}
                    active={item.tabs !== undefined ? isActive(item) : undefined}
                    className={({ isActive }) =>
                      cn(
                        'relative flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-secondary',
                        collapsed && 'justify-center px-0',
                        isActive
                          ? 'bg-secondary text-secondary-foreground'
                          : 'text-muted-foreground',
                      )
                    }
                  />
                </MaybePinnable>
              ));
            }
            const groupCollapsed = isGroupCollapsed(run.group);
            return (
              // Keyed by run index too, not just the group name — a
              // non-contiguous repeat of the same group name (against the
              // documented "adjacent items" contract, but not otherwise
              // guarded against) would otherwise collide on a bare
              // `run.group` key.
              <div key={`${run.group}-${runIndex}`} className={cn(runIndex > 0 && 'pt-3')}>
                {collapsed ? (
                  <div className="my-1 border-t border-border" />
                ) : (
                  <button
                    type="button"
                    aria-expanded={!groupCollapsed}
                    onClick={() => toggleGroup(run.group as string)}
                    className="flex w-full items-center gap-1.5 pl-2 pr-4 pb-2 pt-1 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground hover:text-foreground"
                  >
                    <ChevronDown
                      className={cn('size-3 transition-transform', groupCollapsed && '-rotate-90')}
                    />
                    {run.group}
                  </button>
                )}
                {/* Every item still shows when the whole rail is
                    collapsed (icon strip) regardless of this section's
                    own collapsed state — there's no chevron to have
                    toggled it in the first place. */}
                {!collapsed && groupCollapsed ? null : (
                  // Named after its own section, so a screen-reader user
                  // moving by list knows which one they are in — and so the
                  // pinned region is addressable at all.
                  <ul aria-label={run.group} className="list-none">
                    {run.items.map((item) => (
                      <li key={item.to}>
                        <MaybePinnable item={item}>
                          <NavItemLink
                            item={item}
                            showIcons={showIcons}
                            collapsed={collapsed}
                            active={item.tabs !== undefined ? isActive(item) : undefined}
                            // Deeper than the group header's own pl-2 —
                            // the indent that visually nests items under
                            // their header.
                            className={({ isActive }) =>
                              cn(
                                'relative flex items-center gap-2 border-l-[3px] pl-6 pr-4 py-2 text-sm transition-colors hover:bg-accent',
                                collapsed && 'justify-center px-0',
                                isActive
                                  ? 'border-l-primary bg-primary/10 font-medium text-primary'
                                  : 'border-l-transparent text-foreground',
                              )
                            }
                            // Pulls the icon back left to roughly the group
                            // header's own indent (paint-only offset — the
                            // label's position is untouched, so it still
                            // sits at the item's own deeper pl-6). Skipped
                            // when the whole rail is collapsed: items center
                            // under pl-0 there, nothing to align against.
                            iconClassName={!collapsed ? 'relative -left-4' : undefined}
                          />
                        </MaybePinnable>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </nav>
        <main className="flex-1 overflow-y-auto p-8">
          {tabStrip ? (
            // The shell's, not the page's: it spans the content pane and
            // stays put while the page scrolls under it, which a strip passed
            // in as `children` could do neither of. Links with
            // `aria-current`, not ARIA tabs — each one is a route with its
            // own URL, so it is navigation and is announced as such.
            <nav
              aria-label={tabStrip.item.label}
              className="sticky top-0 z-10 -mx-8 -mt-8 mb-6 bg-background px-8 pt-4"
            >
              <div
                className={cn(
                  'flex flex-wrap gap-1 border-b border-border',
                  contentWidth === 'full' ? 'w-full' : 'mx-auto max-w-4xl',
                )}
              >
                {(tabStrip.item.tabs ?? []).map((tab) => {
                  const current = tab.to === tabStrip.current;
                  return (
                    <Link
                      key={tab.to}
                      to={tab.to}
                      aria-current={current ? 'page' : undefined}
                      className={cn(
                        '-mb-px border-b-2 px-3 py-2 text-sm transition-colors',
                        current
                          ? 'border-primary font-medium text-foreground'
                          : 'border-transparent text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {tab.label}
                    </Link>
                  );
                })}
              </div>
            </nav>
          ) : null}
          <AdminContentWidthContext.Provider value={setContentWidth}>
            <div className={contentWidth === 'full' ? 'w-full' : 'mx-auto max-w-4xl'}>
              {children}
            </div>
          </AdminContentWidthContext.Provider>
        </main>
        {dock ? (
          <aside
            aria-label={dock.label}
            className="flex shrink-0 flex-col overflow-y-auto border-l border-border"
          >
            {dock.content}
          </aside>
        ) : null}
      </div>
      {palette ? (
        <CommandPalette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          destinations={destinations}
          onSelect={(destination) => {
            // An external destination is a real page load, not a route —
            // handing it to the router would try to match it as a path.
            if (destination.external) window.location.assign(destination.to);
            else navigate(destination.to);
          }}
        />
      ) : null}
    </div>
  );
}
