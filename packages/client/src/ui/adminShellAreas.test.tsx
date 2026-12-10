// @vitest-environment jsdom
//
// The rail's outer tier (registry .scratch/app-shell-components/02).
//
// The problem it exists for: a one-tier rail's height is a direct function
// of how many screens the app has, so every new domain adds its rows to
// every user's sidebar, permanently. Capability filtering does not fix it —
// a superuser holds every capability by definition, so filtering returns the
// full set for exactly the person facing the worst version of the problem.
//
// The first describe below is the one that matters most: areas are opt-in,
// and an app that never passes them must render exactly what it renders
// today. Ticket 01 spent four rounds undoing forks caused by the shell not
// bending; a shell that changes under apps that did not ask is the same
// mistake pointed the other way.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router';
import { FileText, Users } from 'lucide-react';
import type { ComponentProps } from 'react';
import { AdminShell } from './AdminShell.js';
import { useAdminNav } from './adminNav.store.js';

// Nav types are DERIVED from the component, not imported by name from
// `./AdminShell.js`. These tests are machine-owned; `AdminShell.tsx` is
// app-owned. A shipped test that imports a named type from an owned file
// only compiles while the app's wrapper keeps its re-export line in step
// with the template — so an app that has customised the wrapper (a brand
// slot, typically) gets a RED BUILD from a block update instead of an
// optional reconcile. That is what happened to emagineer-core on 0.41.0
// when `NavArea` was added (registry .scratch/app-shell-components/04).
//
// Deriving needs only `AdminShell` itself, which every wrapper must export
// whatever else it changes.
type ShellProps = ComponentProps<typeof AdminShell>;
type NavArea = NonNullable<ShellProps['areas']>[number];
type NavItem = NonNullable<ShellProps['items']>[number];

afterEach(() => {
  cleanup();
  useAdminNav.getState().setCollapsed(false);
});

const areas: NavArea[] = [
  {
    id: 'content',
    label: 'Content',
    icon: FileText,
    items: [
      { to: '/posts', label: 'Posts', group: 'Library' },
      { to: '/pages', label: 'Pages', group: 'Library', badge: 3 },
    ],
  },
  {
    id: 'admin',
    label: 'Admin',
    icon: Users,
    items: [
      { to: '/users', label: 'Users' },
      { to: '/roles', label: 'Roles', cap: 'role:read' },
    ],
  },
  {
    id: 'ops',
    label: 'Ops',
    cap: 'ops:read',
    items: [{ to: '/runs', label: 'Runs' }],
  },
];

function shell(
  props: Partial<Parameters<typeof AdminShell>[0]> = {},
  { at = '/posts' }: { at?: string } = {},
) {
  return render(
    <MemoryRouter initialEntries={[at]}>
      <AdminShell {...props}>
        <p>content</p>
      </AdminShell>
    </MemoryRouter>,
  );
}

const areaBar = () => screen.queryByRole('navigation', { name: 'Areas' });

describe('AdminShell — no areas passed', () => {
  const flat: NavItem[] = [
    { to: '/posts', label: 'Posts', group: 'Content' },
    { to: '/settings', label: 'Settings' },
  ];

  it('renders no area bar at all', () => {
    shell({ items: flat });
    expect(areaBar()).toBeNull();
  });

  it('leaves the rail unlabelled, so the DOM is what it was before areas existed', () => {
    // The inner panel only takes an aria-label when there is a second
    // landmark to be distinguished FROM. Adding one unconditionally would
    // be a DOM change for every app that never asked for areas.
    const { container } = shell({ items: flat });
    const navs = container.querySelectorAll('nav');
    expect(navs).toHaveLength(1);
    expect(navs[0]?.getAttribute('aria-label')).toBeNull();
  });

  it('still renders every item and group heading', () => {
    shell({ items: flat });
    expect(screen.getByText('Posts')).toBeTruthy();
    expect(screen.getByText('Settings')).toBeTruthy();
    expect(screen.getByText('Content')).toBeTruthy();
  });

  it('keeps the whole-rail collapse toggle in the rail', () => {
    const { container } = shell({ items: flat });
    const nav = container.querySelector('nav') as HTMLElement;
    expect(within(nav).getByLabelText('Collapse navigation')).toBeTruthy();
  });
});

describe('AdminShell — the area bar', () => {
  it('is a navigation landmark named Areas, distinct from the rail', () => {
    shell({ areas });
    expect(areaBar()).toBeTruthy();
    // The panel is labelled by the selected area, so the two landmarks are
    // tellable apart by a screen-reader user moving between them.
    expect(screen.getByRole('navigation', { name: 'Content' })).toBeTruthy();
  });

  it('gives every area button an accessible name, since the icon alone is not one', () => {
    shell({ areas, can: () => true });
    for (const label of ['Content', 'Admin', 'Ops']) {
      expect(within(areaBar() as HTMLElement).getByRole('button', { name: label })).toBeTruthy();
    }
  });

  it('needs no icon — the label is always visible, unlike in a narrow strip', () => {
    // Ops deliberately has no icon. In the header there is room for the
    // label, so there is nothing to fall back to and no placeholder glyph
    // to invent; the button is complete as it stands.
    shell({ areas, can: () => true });
    const ops = within(areaBar() as HTMLElement).getByRole('button', { name: 'Ops' });
    expect(ops.querySelector('svg')).toBeNull();
    expect(ops.textContent).toBe('Ops');
  });

  it('marks exactly one area current, and not by colour alone', () => {
    shell({ areas }, { at: '/posts' });
    const current = within(areaBar() as HTMLElement)
      .getAllByRole('button')
      .filter((b) => b.getAttribute('aria-current') === 'true');
    expect(current).toHaveLength(1);
    expect(current[0]?.textContent).toContain('Content');
  });
});

describe('AdminShell — the inner panel follows the area', () => {
  it('shows only the selected area items', () => {
    shell({ areas }, { at: '/posts' });
    expect(screen.getByText('Posts')).toBeTruthy();
    expect(screen.queryByText('Users')).toBeNull();
  });

  it('selects the right area when deep-linked to a nested route', () => {
    // No rail entry for /users/42 — the area still has to resolve, or a
    // shared URL lands on someone else's area.
    shell({ areas }, { at: '/users/42' });
    expect(screen.getByRole('navigation', { name: 'Admin' })).toBeTruthy();
    expect(screen.getByText('Users')).toBeTruthy();
  });

  it('switches area on click without navigating', () => {
    shell({ areas }, { at: '/posts' });
    fireEvent.click(within(areaBar() as HTMLElement).getByRole('button', { name: 'Admin' }));
    expect(screen.getByText('Users')).toBeTruthy();
    expect(screen.queryByText('Posts')).toBeNull();
  });

  it('keeps group headings, icons and badges working inside the panel', () => {
    shell({ areas }, { at: '/posts' });
    expect(screen.getByText('Library')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
  });

  it('pins bare `items` into every area, so a Dashboard row needs no area of its own', () => {
    const pinned: NavItem[] = [{ to: '/', label: 'Dashboard', end: true }];
    shell({ items: pinned, areas }, { at: '/posts' });
    expect(screen.getByText('Dashboard')).toBeTruthy();
    fireEvent.click(within(areaBar() as HTMLElement).getByRole('button', { name: 'Admin' }));
    expect(screen.getByText('Dashboard')).toBeTruthy();
  });
});

describe('AdminShell — areas respect capabilities', () => {
  it('hides an area whose own capability the actor lacks', () => {
    shell({ areas, can: (cap) => cap !== 'ops:read' });
    expect(within(areaBar() as HTMLElement).queryByRole('button', { name: 'Ops' })).toBeNull();
  });

  it('hides an area once filtering empties it, rather than render a heading over nothing', () => {
    const gated: NavArea[] = [
      { id: 'content', label: 'Content', items: [{ to: '/posts', label: 'Posts' }] },
      {
        id: 'secret',
        label: 'Secret',
        items: [{ to: '/keys', label: 'Keys', cap: 'key:read' }],
      },
    ];
    shell({ areas: gated, can: () => false });
    expect(within(areaBar() as HTMLElement).queryByRole('button', { name: 'Secret' })).toBeNull();
    expect(within(areaBar() as HTMLElement).getByRole('button', { name: 'Content' })).toBeTruthy();
  });

  it('renders unfiltered while the actor is still loading', () => {
    // Same reason the flat rail does: `can` answers false for everything
    // before /auth/me resolves, and emptying the strip then popping it back
    // on every page load is worse daily than the bug it fixes.
    shell({ areas, can: () => false, capsPending: true });
    expect(within(areaBar() as HTMLElement).getByRole('button', { name: 'Ops' })).toBeTruthy();
  });
});

describe('AdminShell — collapsed with areas', () => {
  it('keeps the area bar, because the header does not collapse', () => {
    // The whole reason areas sit in the header: the map stays visible no
    // matter what the rail is doing. A left-hand strip could only manage
    // that by refusing to collapse with everything else.
    useAdminNav.getState().setCollapsed(true);
    shell({ areas }, { at: '/posts' });
    expect(areaBar()).toBeTruthy();
    expect(within(areaBar() as HTMLElement).getByRole('button', { name: 'Content' })).toBeTruthy();
  });

  it('collapses the rail to icons exactly as it did before areas existed', () => {
    // Not hidden — collapsed. The rail keeps working as an icon strip, so
    // collapsed mode can still reach every screen in the current area.
    useAdminNav.getState().setCollapsed(true);
    shell({ areas }, { at: '/posts' });
    expect(screen.queryByText('Posts')).toBeNull();
    expect(screen.getByTitle('Posts')).toBeTruthy();
  });

  it('keeps the collapse toggle in the rail it collapses', () => {
    const { container } = shell({ areas }, { at: '/posts' });
    const rail = container.querySelector('nav[aria-label="Content"]') as HTMLElement;
    expect(within(rail).getByLabelText('Collapse navigation')).toBeTruthy();
  });

  it('switches area while collapsed without expanding anything', () => {
    useAdminNav.getState().setCollapsed(true);
    shell({ areas }, { at: '/posts' });
    fireEvent.click(within(areaBar() as HTMLElement).getByRole('button', { name: 'Admin' }));
    expect(screen.getByTitle('Users')).toBeTruthy();
    expect(useAdminNav.getState().collapsed).toBe(true);
  });
});

describe('AdminShell — an unlisted route does not relocate the user', () => {
  function GoTo({ to }: { to: string }) {
    const navigate = useNavigate();
    return (
      <button type="button" onClick={() => navigate(to)}>
        go
      </button>
    );
  }

  it('holds the previous area when the route belongs to none', () => {
    // Navigation happens INSIDE one router on purpose: remounting a second
    // MemoryRouter would reset the shell's state and prove nothing about
    // whether the selection is held.
    render(
      <MemoryRouter initialEntries={['/users']}>
        <AdminShell areas={areas}>
          <GoTo to="/profile" />
        </AdminShell>
      </MemoryRouter>,
    );
    expect(screen.getByRole('navigation', { name: 'Admin' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'go' }));

    // /profile has no rail entry anywhere, so the resolver answers null. The
    // strip must hold Admin rather than snap back to the first area under
    // someone standing on an unlisted screen.
    expect(screen.getByRole('navigation', { name: 'Admin' })).toBeTruthy();
    expect(screen.getByText('Users')).toBeTruthy();
  });
});
