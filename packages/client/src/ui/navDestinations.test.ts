// The palette's brain, kept DOM-free (registry
// .scratch/app-shell-components/03). Flattening and ranking are questions
// about arrays and strings; answering them through a render would hide that,
// and the palette's own suite would then be testing two things at once.
import { describe, expect, it } from 'vitest';
import { filterDestinations, toDestinations, type NavItemLike } from './navDestinations.js';

const items: NavItemLike[] = [{ to: '/', label: 'Dashboard' }];
const areas = [
  {
    label: 'Economy',
    items: [
      { to: '/shop', label: 'Shop', keywords: ['money', 'pricing'], group: 'Catalog' },
      { to: '/rewards', label: 'Rewards', group: 'Catalog' },
    ] as NavItemLike[],
  },
  {
    label: 'Analytics',
    items: [{ to: '/reports', label: 'Reports' }] as NavItemLike[],
  },
];

describe('toDestinations', () => {
  it('flattens items and areas into one list', () => {
    expect(toDestinations(items, areas).map((d) => d.to)).toEqual([
      '/',
      '/shop',
      '/rewards',
      '/reports',
    ]);
  });

  it('carries the area and group so a result can show where it lives', () => {
    // The palette teaches the map rather than routing around it: someone who
    // repeatedly finds Shop under "Economy" learns where it lives.
    const shop = toDestinations(items, areas).find((d) => d.to === '/shop');
    expect(shop?.area).toBe('Economy');
    expect(shop?.group).toBe('Catalog');
  });

  it('leaves area and group undefined for a bare item', () => {
    const dash = toDestinations(items, areas).find((d) => d.to === '/');
    expect(dash?.area).toBeUndefined();
    expect(dash?.group).toBeUndefined();
  });

  it('works with no areas at all, which is most apps', () => {
    expect(toDestinations(items, []).map((d) => d.label)).toEqual(['Dashboard']);
  });
});

describe('filterDestinations', () => {
  const all = toDestinations(items, areas);

  it('returns everything in declaration order for an empty query', () => {
    expect(filterDestinations(all, '').map((d) => d.to)).toEqual([
      '/',
      '/shop',
      '/rewards',
      '/reports',
    ]);
    expect(filterDestinations(all, '   ')).toHaveLength(4);
  });

  it('matches case-insensitively on a substring of the label', () => {
    expect(filterDestinations(all, 'REWA').map((d) => d.label)).toEqual(['Rewards']);
  });

  it('finds a screen by a keyword its label does not contain', () => {
    // Labels are chosen for a rail, not for recall — "money" has to find the
    // shop or the palette only serves people who already know the label.
    expect(filterDestinations(all, 'money').map((d) => d.label)).toEqual(['Shop']);
  });

  it('finds a screen by its area name', () => {
    expect(filterDestinations(all, 'analytics').map((d) => d.label)).toEqual(['Reports']);
  });

  it('ranks a label prefix above a label substring', () => {
    const ranked = filterDestinations(
      toDestinations(
        [
          { to: '/a', label: 'Reboot' },
          { to: '/b', label: 'Rewards' },
        ],
        [],
      ),
      're',
    );
    expect(ranked.map((d) => d.label)).toEqual(['Reboot', 'Rewards']);
  });

  it('ranks a label match above a keyword-only match', () => {
    const ranked = filterDestinations(
      toDestinations(
        [
          { to: '/a', label: 'Invoices', keywords: ['shop'] },
          { to: '/b', label: 'Shop' },
        ],
        [],
      ),
      'shop',
    );
    expect(ranked.map((d) => d.label)).toEqual(['Shop', 'Invoices']);
  });

  it('keeps declaration order among equally good matches, so the list is stable', () => {
    const ranked = filterDestinations(
      toDestinations(
        [
          { to: '/a', label: 'Runs' },
          { to: '/b', label: 'Runners' },
        ],
        [],
      ),
      'run',
    );
    expect(ranked.map((d) => d.label)).toEqual(['Runs', 'Runners']);
  });

  it('returns nothing for a query that matches nothing', () => {
    expect(filterDestinations(all, 'zzzz')).toEqual([]);
  });
});

describe('toDestinations — items with tabs (app-shell-components/08)', () => {
  const tabbed: NavItemLike[] = [
    {
      to: '/brickies',
      label: 'Brickies',
      keywords: ['figures'],
      tabs: [
        { to: '/brickies', label: 'Browse' },
        { to: '/brickies/exports', label: 'Exports' },
      ],
    },
  ];
  const all = toDestinations([], [{ label: 'Ops', items: tabbed }]);

  it('lists each tab as its own destination, and not the row as well', () => {
    expect(all.map((d) => [d.to, d.label])).toEqual([
      ['/brickies', 'Browse'],
      ['/brickies/exports', 'Exports'],
    ]);
  });

  it('labels each tab with its parent, so the palette says where it lives', () => {
    expect(all.map((d) => [d.area, d.group])).toEqual([
      ['Ops', 'Brickies'],
      ['Ops', 'Brickies'],
    ]);
  });

  it('lands on the tab when its own name is typed', () => {
    expect(filterDestinations(all, 'exports')[0]?.to).toBe('/brickies/exports');
  });

  it("still finds every tab by the parent's name and keywords", () => {
    expect(filterDestinations(all, 'brickies').map((d) => d.label)).toEqual(['Browse', 'Exports']);
    expect(filterDestinations(all, 'figures')).toHaveLength(2);
  });

  it('treats an item with an empty tab list as a plain item', () => {
    const plain = toDestinations([{ to: '/x', label: 'X', tabs: [] }], []);
    expect(plain.map((d) => d.label)).toEqual(['X']);
  });
});
