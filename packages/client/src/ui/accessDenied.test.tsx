// @vitest-environment jsdom
//
// A refusal is not a fault (registry .scratch/capability-gated-nav/02), and
// the nav should not advertise what the actor cannot open (01).
//
// Both come from one incident: six generated models appeared in the rail, the
// signed-in role held none of their read capabilities, and every list rendered
// "Could not load". The app author reasonably inferred infrastructure and said
// the database was down. It was fine — every response was a 403, and the
// status was in the payload the screen discarded.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { AccessDenied } from './AccessDenied.js';
import { isForbidden } from './httpStatus.js';
import type { ComponentProps } from 'react';
import { AdminShell } from './AdminShell.js';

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
type NavItem = NonNullable<ShellProps['items']>[number];

afterEach(cleanup);

describe('isForbidden', () => {
  it('sees a 403 that arrived as DATA, which is how ts-rest resolves non-2xx', () => {
    expect(isForbidden({ data: { status: 403, body: {} }, isError: false })).toBe(true);
  });

  it('sees a 403 that arrived as an error, for clients that throw on non-2xx', () => {
    expect(isForbidden({ error: { status: 403 } })).toBe(true);
  });

  it('is false for a fault, which must keep the retryable failure state', () => {
    expect(isForbidden({ error: new Error('network down') })).toBe(false);
    expect(isForbidden({ data: { status: 500 } })).toBe(false);
  });

  it('is false for success, and for nonsense', () => {
    expect(isForbidden({ data: { status: 200, body: { items: [] } } })).toBe(false);
    expect(isForbidden(undefined)).toBe(false);
    expect(isForbidden(null)).toBe(false);
    expect(isForbidden('403')).toBe(false);
  });
});

describe('AccessDenied', () => {
  it('says the actor lacks access, not that something failed', () => {
    render(<AccessDenied />);
    expect(screen.getByText("You don't have access to this.")).toBeTruthy();
    expect(screen.queryByText(/could not load/i)).toBeNull();
  });

  it('names the capability, since the reader is often who must ask for it', () => {
    render(<AccessDenied cap="post:read" />);
    expect(screen.getByText('post:read')).toBeTruthy();
  });

  it('offers no retry — retrying a refusal is cargo-culting', () => {
    const { container } = render(<AccessDenied cap="post:read" />);
    expect(container.querySelectorAll('button')).toHaveLength(0);
    expect(screen.queryByText(/try again|retry/i)).toBeNull();
  });
});

const items: NavItem[] = [
  { to: '/posts', label: 'Posts', cap: 'post:read', group: 'Content' },
  { to: '/pages', label: 'Pages', cap: 'page:read', group: 'Content' },
  { to: '/settings', label: 'Settings' },
];

function shell(props: Partial<Parameters<typeof AdminShell>[0]>) {
  return render(
    <MemoryRouter>
      <AdminShell items={items} {...props}>
        <p>content</p>
      </AdminShell>
    </MemoryRouter>,
  );
}

describe('AdminShell — capability-filtered nav', () => {
  it('renders every item when no `can` is given, so upgrading changes nothing', () => {
    shell({});
    expect(screen.getByText('Posts')).toBeTruthy();
    expect(screen.getByText('Pages')).toBeTruthy();
    expect(screen.getByText('Settings')).toBeTruthy();
  });

  it('hides an item whose capability the actor lacks — absent, not disabled', () => {
    shell({ can: (cap) => cap === 'post:read' });
    expect(screen.getByText('Posts')).toBeTruthy();
    expect(screen.queryByText('Pages')).toBeNull();
    // A disabled entry would still advertise something unobtainable.
    expect(screen.queryByText(/pages/i)).toBeNull();
  });

  it('always renders an item with no capability', () => {
    shell({ can: () => false });
    expect(screen.getByText('Settings')).toBeTruthy();
  });

  it('shows everything to a holder of all capabilities', () => {
    shell({ can: () => true });
    for (const label of ['Posts', 'Pages', 'Settings']) {
      expect(screen.getByText(label)).toBeTruthy();
    }
  });

  it('omits a group heading once filtering empties the group', () => {
    // An empty "Content" heading is its own small lie.
    shell({ can: (cap) => cap === 'nothing:at-all' });
    expect(screen.queryByText('Content')).toBeNull();
    expect(screen.getByText('Settings')).toBeTruthy();
  });

  it('renders unfiltered while the actor is still loading', () => {
    // `can` answers false for everything before /auth/me resolves. Filtering
    // during that window empties the rail and pops it back on every page
    // load — worse daily than the bug the filtering fixes.
    shell({ can: () => false, capsPending: true });
    expect(screen.getByText('Posts')).toBeTruthy();
    expect(screen.getByText('Pages')).toBeTruthy();
  });
});
