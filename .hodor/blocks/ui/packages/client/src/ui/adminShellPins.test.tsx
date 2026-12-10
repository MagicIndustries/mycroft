// @vitest-environment jsdom
//
// User-pinnable nav items (registry .scratch/app-shell-components/05).
//
// The shell already had pinning, but only the AUTHOR could do it: bare
// `items` render above the area's own. Which three screens a person opens
// twenty times a day is a fact about the person, not the app — an economy
// designer and someone doing catalogue forensics share a rail and want
// completely different things at the top of it.
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { ComponentProps } from 'react';
import { AdminShell } from './AdminShell.js';
import { useAdminNav } from './adminNav.store.js';
import { useAdminPins } from './adminPins.store.js';

type ShellProps = ComponentProps<typeof AdminShell>;
type NavArea = NonNullable<ShellProps['areas']>[number];
type NavItem = NonNullable<ShellProps['items']>[number];

afterEach(() => {
  cleanup();
  useAdminNav.getState().setCollapsed(false);
  useAdminPins.getState().setPins([]);
});

const items: NavItem[] = [{ to: '/', label: 'Dashboard', end: true }];
const areas: NavArea[] = [
  {
    id: 'economy',
    label: 'Economy',
    items: [
      { to: '/shop', label: 'Shop', group: 'Catalog' },
      { to: '/rewards', label: 'Rewards', group: 'Catalog' },
      { to: '/secrets', label: 'Secrets', cap: 'secret:read' },
    ],
  },
  { id: 'analytics', label: 'Analytics', items: [{ to: '/reports', label: 'Reports' }] },
];

function shell(props: Partial<ShellProps> = {}, at = '/shop') {
  return render(
    <MemoryRouter initialEntries={[at]}>
      <AdminShell items={items} areas={areas} {...props}>
        <p>content</p>
      </AdminShell>
    </MemoryRouter>,
  );
}

const pinnedRegion = () => screen.queryByRole('list', { name: 'Pinned' });
const pinButton = (label: string) => screen.getByRole('button', { name: `Pin ${label}` });
const area = (label: string) =>
  within(screen.getByRole('navigation', { name: 'Areas' })).getByRole('button', { name: label });

describe('AdminShell — not pinnable', () => {
  it('renders no pin controls at all', () => {
    shell();
    expect(screen.queryByRole('button', { name: /^Pin / })).toBeNull();
    expect(pinnedRegion()).toBeNull();
  });

  it('leaves each item as a bare link, with no wrapper row', () => {
    // The pin button cannot live INSIDE NavLink — nested interactive elements
    // are invalid and break keyboard semantics — so a pinnable row grows a
    // wrapper. An app that never asked for pinning must not get it.
    const { container } = shell();
    const link = container.querySelector('a[href="/shop"]') as HTMLElement;
    expect(link.parentElement?.tagName).toBe('LI');
  });
});

describe('AdminShell — pinning', () => {
  it('offers a pin control naming the item it acts on', () => {
    // "Pin" alone is useless to a screen-reader user moving through a rail
    // of twelve identical buttons.
    shell({ pinnable: true });
    expect(pinButton('Shop')).toBeTruthy();
  });

  it('lifts a pinned item into its own region, keeping the original in place', () => {
    shell({ pinnable: true });
    fireEvent.click(pinButton('Shop'));

    const region = pinnedRegion() as HTMLElement;
    expect(within(region).getByText('Shop')).toBeTruthy();
    // Pinning copies, it never moves: the home copy stays where the app put
    // it, so "it's under Economy" is still true for whoever you are helping.
    expect(screen.getAllByText('Shop')).toHaveLength(2);
    expect(screen.getByText('Catalog')).toBeTruthy();
  });

  it('unpins from the pinned entry itself', () => {
    // The thing you regret is undone where you are looking, rather than by
    // finding the original item again.
    shell({ pinnable: true });
    fireEvent.click(pinButton('Shop'));
    const region = pinnedRegion() as HTMLElement;
    fireEvent.click(within(region).getByRole('button', { name: 'Unpin Shop' }));
    expect(pinnedRegion()).toBeNull();
    expect(screen.getAllByText('Shop')).toHaveLength(1);
  });

  it('keeps pin order rather than nav order', () => {
    // You pin what you can see, so reaching Reports means visiting its area —
    // which is the real flow anyway: you pin a screen while using it.
    shell({ pinnable: true });
    fireEvent.click(area('Analytics'));
    fireEvent.click(pinButton('Reports'));
    fireEvent.click(area('Economy'));
    fireEvent.click(pinButton('Shop'));

    const labels = within(pinnedRegion() as HTMLElement)
      .getAllByRole('link')
      .map((a) => a.textContent);
    // Nav order would put Shop first — Economy is declared before Analytics.
    expect(labels).toEqual(['Reports', 'Shop']);
  });

  it('keeps a pinned item reachable from every other area', () => {
    // This is the whole point. Areas deliberately put a click between you and
    // anything outside your current domain, which is right as a default and
    // exactly wrong for the two or three screens you personally live in.
    shell({ pinnable: true });
    fireEvent.click(area('Analytics'));
    fireEvent.click(pinButton('Reports'));

    fireEvent.click(area('Economy'));
    expect(within(pinnedRegion() as HTMLElement).getByText('Reports')).toBeTruthy();
    // And its home copy is not dragged along into the wrong area.
    expect(screen.getAllByText('Reports')).toHaveLength(1);
  });

  it('never offers to pin a screen the actor cannot open', () => {
    shell({ pinnable: true, can: (cap) => cap !== 'secret:read' });
    expect(screen.queryByRole('button', { name: 'Pin Secrets' })).toBeNull();
  });

  it('drops a stored pin the actor cannot open', () => {
    useAdminPins.getState().setPins(['/secrets']);
    shell({ pinnable: true, can: (cap) => cap !== 'secret:read' });
    expect(pinnedRegion()).toBeNull();
  });

  it('drops a stored pin to a route that no longer exists', () => {
    useAdminPins.getState().setPins(['/deleted-screen']);
    shell({ pinnable: true });
    expect(pinnedRegion()).toBeNull();
  });

  it('does not offer to pin what the author already pinned', () => {
    // Dashboard is a bare `item` alongside areas, so it already renders above
    // every area for everyone. Pinning it would spend one of five slots to
    // duplicate a row that is permanently on screen. Found by looking at it
    // in a browser, not by a test.
    shell({ pinnable: true });
    expect(screen.queryByRole('button', { name: 'Pin Dashboard' })).toBeNull();
    expect(screen.getByText('Dashboard')).toBeTruthy();
  });

  it('drops a stored pin the author has since pinned for everyone', () => {
    // Otherwise it renders a second copy of an always-visible row inside the
    // user's own five slots — and since such an item carries no pin control,
    // one they could never remove. Caught in a browser, where the unpin
    // button was simply missing.
    useAdminPins.getState().setPins(['/']);
    shell({ pinnable: true });
    expect(pinnedRegion()).toBeNull();
    expect(screen.getAllByText('Dashboard')).toHaveLength(1);
  });

  it('is operable by keyboard alone', () => {
    shell({ pinnable: true });
    const button = pinButton('Shop');
    button.focus();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    expect(within(pinnedRegion() as HTMLElement).getByText('Shop')).toBeTruthy();
  });
});

describe('AdminShell — the cap', () => {
  const many: NavArea[] = [
    {
      id: 'big',
      label: 'Big',
      items: Array.from({ length: 7 }, (_, i) => ({ to: `/s${i}`, label: `Screen ${i}` })),
    },
  ];

  it('refuses a sixth pin rather than evicting one the user chose', () => {
    // Silently dropping a deliberate pin is the kind of small betrayal that
    // stops people trusting a feature.
    render(
      <MemoryRouter initialEntries={['/s0']}>
        <AdminShell areas={many} pinnable>
          <p>content</p>
        </AdminShell>
      </MemoryRouter>,
    );
    for (let i = 0; i < 5; i += 1) fireEvent.click(pinButton(`Screen ${i}`));
    expect(within(pinnedRegion() as HTMLElement).getAllByRole('link')).toHaveLength(5);

    const sixth = pinButton('Screen 5');
    expect(sixth.getAttribute('aria-disabled')).toBe('true');
    // Disabled with no explanation is a dead end; say what to do instead.
    expect(sixth.getAttribute('title')).toMatch(/unpin/i);

    fireEvent.click(sixth);
    expect(within(pinnedRegion() as HTMLElement).getAllByRole('link')).toHaveLength(5);
    expect(screen.queryByText('Screen 5')).toBeTruthy();
  });

  it('lets pinning resume once something is unpinned', () => {
    render(
      <MemoryRouter initialEntries={['/s0']}>
        <AdminShell areas={many} pinnable>
          <p>content</p>
        </AdminShell>
      </MemoryRouter>,
    );
    for (let i = 0; i < 5; i += 1) fireEvent.click(pinButton(`Screen ${i}`));
    const region = pinnedRegion() as HTMLElement;
    fireEvent.click(within(region).getByRole('button', { name: 'Unpin Screen 0' }));
    expect(pinButton('Screen 5').hasAttribute('aria-disabled')).toBe(false);
    expect(pinButton('Screen 5').hasAttribute('aria-describedby')).toBe(false);
  });

  it('keeps a capped control in the tab order, with the reason as its description', () => {
    // Natively `disabled` drops a button from the tab order, and `title` only
    // reaches a mouse: a keyboard user would tab past every pin control at
    // the cap and never learn why pinning stopped (app-shell-components/06).
    render(
      <MemoryRouter initialEntries={['/s0']}>
        <AdminShell areas={many} pinnable>
          <p>content</p>
        </AdminShell>
      </MemoryRouter>,
    );
    for (let i = 0; i < 5; i += 1) fireEvent.click(pinButton(`Screen ${i}`));

    const sixth = pinButton('Screen 5');
    expect(sixth.hasAttribute('disabled')).toBe(false);
    sixth.focus();
    expect(document.activeElement).toBe(sixth);
    expect(sixth).toHaveProperty('tabIndex', 0);

    const reason = document.getElementById(sixth.getAttribute('aria-describedby') ?? '');
    expect(reason?.textContent).toMatch(/limit reached \(5\).*unpin/i);

    // Focusable must not mean actionable: Enter on it still refuses.
    fireEvent.keyDown(sixth, { key: 'Enter' });
    fireEvent.click(sixth);
    expect(within(pinnedRegion() as HTMLElement).getAllByRole('link')).toHaveLength(5);
  });
});

describe('AdminShell — the storage seam', () => {
  it('persists to its own store when the app supplies none', () => {
    shell({ pinnable: true });
    fireEvent.click(pinButton('Shop'));
    expect(useAdminPins.getState().pins).toEqual(['/shop']);
  });

  it('lets the app own storage entirely', () => {
    // The seam that lets pins follow a person rather than a browser: the app
    // hands in `pins` and gets told when they change, and nothing in the
    // block's own store is involved.
    const onPinsChange = vi.fn();
    function Controlled() {
      const [pins, setPins] = useState<string[]>([]);
      return (
        <MemoryRouter initialEntries={['/shop']}>
          <AdminShell
            items={items}
            areas={areas}
            pinnable
            pins={pins}
            onPinsChange={(next) => {
              onPinsChange(next);
              setPins(next);
            }}
          >
            <p>content</p>
          </AdminShell>
        </MemoryRouter>
      );
    }
    render(<Controlled />);
    fireEvent.click(pinButton('Shop'));
    expect(onPinsChange).toHaveBeenCalledWith(['/shop']);
    expect(within(pinnedRegion() as HTMLElement).getByText('Shop')).toBeTruthy();
    // The block's own store stayed out of it entirely.
    expect(useAdminPins.getState().pins).toEqual([]);
  });
});

describe('AdminShell — pinning without areas', () => {
  it('works on a one-tier rail too', () => {
    const flat: NavItem[] = [
      { to: '/posts', label: 'Posts', group: 'Content' },
      { to: '/users', label: 'Users', group: 'Admin' },
    ];
    render(
      <MemoryRouter initialEntries={['/posts']}>
        <AdminShell items={flat} pinnable>
          <p>content</p>
        </AdminShell>
      </MemoryRouter>,
    );
    fireEvent.click(pinButton('Users'));
    expect(within(pinnedRegion() as HTMLElement).getByText('Users')).toBeTruthy();
  });

  // Presence alone let pins render under the LAST group — the bottom of the
  // rail — and still pass. Where they land is the whole point of pinning.
  const precedes = (a: Element, b: Element) =>
    (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  const homeLink = (label: string) =>
    screen
      .getAllByRole('link', { name: label })
      .find((link) => !pinnedRegion()?.contains(link)) as HTMLElement;

  it('puts pins below the leading ungrouped items and above the first group', () => {
    const rail: NavItem[] = [
      { to: '/', label: 'Dashboard' },
      { to: '/posts', label: 'Posts', group: 'Content' },
      { to: '/users', label: 'Users', group: 'Admin' },
    ];
    render(
      <MemoryRouter initialEntries={['/posts']}>
        <AdminShell items={rail} pinnable>
          <p>content</p>
        </AdminShell>
      </MemoryRouter>,
    );
    fireEvent.click(pinButton('Users'));
    const pinned = pinnedRegion() as HTMLElement;
    expect(precedes(homeLink('Dashboard'), pinned)).toBe(true);
    expect(precedes(pinned, homeLink('Posts'))).toBe(true);
    expect(precedes(pinned, homeLink('Users'))).toBe(true);
  });

  it('puts pins first on a rail with no groups at all', () => {
    const plain: NavItem[] = [
      { to: '/', label: 'Dashboard' },
      { to: '/posts', label: 'Posts' },
    ];
    render(
      <MemoryRouter initialEntries={['/']}>
        <AdminShell items={plain} pinnable>
          <p>content</p>
        </AdminShell>
      </MemoryRouter>,
    );
    fireEvent.click(pinButton('Posts'));
    expect(precedes(pinnedRegion() as HTMLElement, homeLink('Dashboard'))).toBe(true);
  });
});
