// Which nav items a user has lifted to the top of their rail
// (registry .scratch/app-shell-components/05). DOM-free: resolving pins is a
// question about two arrays and a list of route strings, and answering it
// through a render would hide that.
import { describe, expect, it } from 'vitest';
import { resolvePins, type PinnableItem } from './pins.js';

const items: PinnableItem[] = [{ to: '/', label: 'Dashboard' }];
const areas = [
  {
    items: [
      { to: '/shop', label: 'Shop' },
      { to: '/rewards', label: 'Rewards' },
    ],
  },
  { items: [{ to: '/reports', label: 'Reports' }] },
];

describe('resolvePins', () => {
  it('returns nothing when nothing is pinned', () => {
    expect(resolvePins(items, areas, [])).toEqual([]);
  });

  it('lifts an item out of an area by its route', () => {
    expect(resolvePins(items, areas, ['/shop']).map((i) => i.label)).toEqual(['Shop']);
  });

  it('lifts a bare item too — pinning is not only for area items', () => {
    expect(resolvePins(items, areas, ['/']).map((i) => i.label)).toEqual(['Dashboard']);
  });

  it('keeps pin order, not nav order', () => {
    // The point of a pin is that the user chose where it sits.
    expect(resolvePins(items, areas, ['/reports', '/shop']).map((i) => i.label)).toEqual([
      'Reports',
      'Shop',
    ]);
  });

  it('skips a pin to a route that no longer exists', () => {
    // Nav arrays change under stored pins; this is certain to happen rather
    // than merely possible. A dead pin is dropped, never rendered as a link
    // to nowhere.
    expect(resolvePins(items, areas, ['/gone', '/shop']).map((i) => i.label)).toEqual(['Shop']);
  });

  it('skips a pin the actor can no longer open', () => {
    // Callers pass the ALREADY capability-filtered set, so an unauthorised
    // screen is simply not there to resolve against — no separate check, and
    // no way for the two rules to disagree.
    const filtered = [{ items: [{ to: '/rewards', label: 'Rewards' }] }];
    expect(resolvePins([], filtered, ['/shop', '/rewards']).map((i) => i.label)).toEqual([
      'Rewards',
    ]);
  });

  it('de-duplicates a route pinned twice', () => {
    expect(resolvePins(items, areas, ['/shop', '/shop'])).toHaveLength(1);
  });

  it('resolves a route that appears in two areas once, taking the first', () => {
    const twice = [
      { items: [{ to: '/shop', label: 'Shop' }] },
      { items: [{ to: '/shop', label: 'Shop (copy)' }] },
    ];
    expect(resolvePins([], twice, ['/shop']).map((i) => i.label)).toEqual(['Shop']);
  });

  it('tolerates a junk stored value rather than throwing', () => {
    // localStorage can hold anything a previous version wrote, or anything a
    // user pasted. An unpinned rail is the right answer; a crash is not.
    expect(resolvePins(items, areas, ['', '/shop'])).toHaveLength(1);
  });
});
