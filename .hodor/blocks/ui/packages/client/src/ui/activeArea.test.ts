// The rail's outer tier derives its selection from the route, so this is
// where "a shared URL lands somewhere coherent" is actually decided. Kept
// DOM-free on purpose: every case below is a question about strings, and
// answering it through a render would hide that.
import { describe, expect, it } from 'vitest';
import { resolveActiveArea, type AreaLike } from './activeArea.js';

const areas: AreaLike[] = [
  { id: 'content', items: [{ to: '/posts' }, { to: '/pages' }] },
  { id: 'catalog', items: [{ to: '/catalog' }] },
  { id: 'records', items: [{ to: '/catalog/records' }] },
  { id: 'ops', items: [{ to: '/runs' }], basePath: ['/diagnostics'] },
];

describe('resolveActiveArea', () => {
  it('selects the area owning an exactly-matched route', () => {
    expect(resolveActiveArea(areas, '/posts')).toBe('content');
  });

  it('selects the area owning a nested route, so a detail screen keeps its area', () => {
    // The case that makes this worth deriving at all: /posts/7/edit has no
    // rail entry of its own and must still light up Content.
    expect(resolveActiveArea(areas, '/posts/7/edit')).toBe('content');
  });

  it('gives the longest prefix the win — the more specific claim is the one meant', () => {
    expect(resolveActiveArea(areas, '/catalog/records/12')).toBe('records');
    expect(resolveActiveArea(areas, '/catalog/settings')).toBe('catalog');
  });

  it('matches on segment boundaries, so /post is not /posts', () => {
    expect(resolveActiveArea(areas, '/post')).toBeNull();
    expect(resolveActiveArea(areas, '/postsomething')).toBeNull();
  });

  it('treats a root item as exact-only, or it would claim every route', () => {
    const withRoot: AreaLike[] = [{ id: 'home', items: [{ to: '/' }] }, ...areas];
    expect(resolveActiveArea(withRoot, '/')).toBe('home');
    expect(resolveActiveArea(withRoot, '/posts')).toBe('content');
  });

  it('matches a basePath prefix an area owns without a rail entry', () => {
    expect(resolveActiveArea(areas, '/diagnostics/queues')).toBe('ops');
  });

  it('never matches an external item — there is no client route to compare', () => {
    const withExternal: AreaLike[] = [
      { id: 'docs', items: [{ to: 'https://docs.example.com', external: true }] },
    ];
    expect(resolveActiveArea(withExternal, 'https://docs.example.com')).toBeNull();
  });

  it('returns null for a route no area owns, rather than guessing', () => {
    // The caller holds its previous selection on null. Guessing here is what
    // would make an unlisted screen relocate the user.
    expect(resolveActiveArea(areas, '/profile')).toBeNull();
  });

  it('returns null when there are no areas at all', () => {
    expect(resolveActiveArea([], '/posts')).toBeNull();
  });

  it('breaks a tie on declaration order, so the answer is stable', () => {
    const tied: AreaLike[] = [
      { id: 'first', items: [{ to: '/shared' }] },
      { id: 'second', items: [{ to: '/shared' }] },
    ];
    expect(resolveActiveArea(tied, '/shared')).toBe('first');
  });
});

describe('resolveActiveArea — items with tabs (app-shell-components/08)', () => {
  // The row points at its first tab, but every tab is the area's: a tab
  // whose route shares no prefix with the first must still select it.
  const tabbed: AreaLike[] = [
    { id: 'content', items: [{ to: '/posts' }] },
    {
      id: 'catalogue',
      items: [{ to: '/catalogue', tabs: [{ to: '/catalogue' }, { to: '/catalog-status' }] }],
    },
  ];

  it('selects the area for a tab whose route the row does not point at', () => {
    expect(resolveActiveArea(tabbed, '/catalog-status')).toBe('catalogue');
  });

  it('selects it for a route beneath a tab too', () => {
    expect(resolveActiveArea(tabbed, '/catalog-status/7')).toBe('catalogue');
  });
});
