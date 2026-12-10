// A destination's sub-screens (registry .scratch/app-shell-components/08),
// kept DOM-free like activeArea and pins: which tabs an actor gets, and which
// strip a route shows, are questions about arrays and strings.
//
// The matching rules are the ones emagineer-core's hub settled on when it
// built this in app code (its `resolveNav`/`resolveTabs`), so moving the hub
// onto the shell changes nothing a person sees.
import { describe, expect, it } from 'vitest';
import {
  ownsRoute,
  resolveTabStrip,
  resolveTabbedItem,
  tabbedItemActive,
  type TabbedItemLike,
} from './navTabs.js';

const brickies: TabbedItemLike = {
  to: '/ignored',
  label: 'Brickies',
  tabs: [
    { to: '/brickies', label: 'Browse', cap: 'brickie:inspect' },
    { to: '/brickies/exports', label: 'Exports', cap: 'brickie-export:run' },
    { to: '/brickies/rebuilds', label: 'Rebuilds', cap: 'brickie-rebuild:run' },
  ],
};
const holds =
  (...caps: string[]) =>
  (cap: string) =>
    caps.includes(cap);

describe('resolveTabbedItem', () => {
  it('leaves an item without tabs exactly as it was', () => {
    const plain = { to: '/posts', label: 'Posts' };
    expect(resolveTabbedItem(plain, holds())).toBe(plain);
  });

  it('keeps every tab when not filtering', () => {
    expect(resolveTabbedItem(brickies, undefined)?.tabs).toHaveLength(3);
  });

  it('points the row at the first tab, not at its own `to`', () => {
    expect(resolveTabbedItem(brickies, undefined)?.to).toBe('/brickies');
  });

  it('drops tabs the actor cannot open and points at the first one they can', () => {
    const resolved = resolveTabbedItem(
      brickies,
      holds('brickie-export:run', 'brickie-rebuild:run'),
    );
    expect(resolved?.tabs?.map((t) => t.label)).toEqual(['Exports', 'Rebuilds']);
    expect(resolved?.to).toBe('/brickies/exports');
  });

  it('drops the whole item when no tab survives', () => {
    expect(resolveTabbedItem(brickies, holds('something:else'))).toBeNull();
  });

  it('keeps an ungated tab for everyone', () => {
    const item = { to: '/x', label: 'X', tabs: [{ to: '/x/a', label: 'A' }] };
    expect(resolveTabbedItem(item, holds())?.to).toBe('/x/a');
  });
});

describe('resolveTabStrip', () => {
  const items = [{ to: '/posts', label: 'Posts' }, brickies];

  it('picks the longest owning tab, so a sibling sub-route is not claimed by its parent', () => {
    expect(resolveTabStrip(items, '/brickies/exports')?.current).toBe('/brickies/exports');
  });

  it('keeps a detail screen under the tab that owns it', () => {
    expect(resolveTabStrip(items, '/brickies/42')?.current).toBe('/brickies');
  });

  it('returns the owning item, so the strip can be named after it', () => {
    expect(resolveTabStrip(items, '/brickies')?.item.label).toBe('Brickies');
  });

  it('returns null for a route no tab owns', () => {
    expect(resolveTabStrip(items, '/posts')).toBeNull();
  });

  it('returns null when only one tab survived: a strip of one is furniture', () => {
    const one = resolveTabbedItem(brickies, holds('brickie:inspect'));
    expect(one).not.toBeNull();
    expect(resolveTabStrip([one as TabbedItemLike], '/brickies')).toBeNull();
  });

  it('does not let a shared spelling claim a route', () => {
    expect(resolveTabStrip(items, '/brickiesx')).toBeNull();
  });
});

describe('tabbedItemActive', () => {
  it('is lit on every tab and beneath them', () => {
    expect(tabbedItemActive(brickies, '/brickies/rebuilds')).toBe(true);
    expect(tabbedItemActive(brickies, '/brickies/rebuilds/9')).toBe(true);
  });

  it('is not lit elsewhere', () => {
    expect(tabbedItemActive(brickies, '/posts')).toBe(false);
  });
});

describe('ownsRoute', () => {
  it('treats `/` as exact-only, or it would own every route', () => {
    expect(ownsRoute('/', '/posts')).toBe(false);
    expect(ownsRoute('/', '/')).toBe(true);
  });

  it('ignores a trailing slash on the tab', () => {
    expect(ownsRoute('/posts/', '/posts/7')).toBe(true);
  });
});
