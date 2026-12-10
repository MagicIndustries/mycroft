// @vitest-environment jsdom
//
// The command palette (registry .scratch/app-shell-components/03).
//
// Why it exists beside areas rather than instead of them: you cannot search
// for a screen you do not know exists. The palette rewards the person who
// already has the map and does nothing for the person building one — the
// wrong tool for discovery, the best tool for traversal, and the single best
// answer for a superuser, who by definition sees every destination and is
// therefore worst served by any amount of gating or grouping.
//
// WHAT IS DELIBERATELY NOT TESTED HERE: the focus trap, for the same reason
// dialogFocus.test.tsx does not test it — jsdom has no real tab order, so a
// trap test would pass against a trap that does not exist. The palette gets
// its trap from DialogFrameBase, which is Base UI's, verified in a browser.
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { ComponentProps } from 'react';
import { AdminShell } from './AdminShell.js';
import { CommandPalette } from './CommandPalette.js';
import type { Destination } from './navDestinations.js';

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

afterEach(cleanup);

const destinations: Destination[] = [
  { to: '/', label: 'Dashboard' },
  { to: '/shop', label: 'Shop', area: 'Economy', group: 'Catalog', keywords: ['money'] },
  { to: '/rewards', label: 'Rewards', area: 'Economy', group: 'Catalog' },
  { to: '/reports', label: 'Reports', area: 'Analytics' },
];

function open(onSelect = vi.fn()) {
  function Harness() {
    const [isOpen, setOpen] = useState(true);
    return (
      <CommandPalette
        open={isOpen}
        onClose={() => setOpen(false)}
        destinations={destinations}
        onSelect={onSelect}
      />
    );
  }
  render(<Harness />);
  return onSelect;
}

const input = () => screen.getByRole('combobox');
const options = () => screen.queryAllByRole('option');
const highlighted = () =>
  options().find((o) => o.id === input().getAttribute('aria-activedescendant'));

describe('CommandPalette — structure', () => {
  it('is a combobox driving a listbox', () => {
    open();
    expect(input()).toBeTruthy();
    expect(screen.getByRole('listbox')).toBeTruthy();
    expect(input().getAttribute('aria-controls')).toBe(screen.getByRole('listbox').id);
  });

  it('lists every destination before anything is typed', () => {
    open();
    expect(options()).toHaveLength(4);
  });

  it('shows the area and group, so the palette teaches the map', () => {
    open();
    expect(screen.getAllByText(/Economy/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Catalog/).length).toBeGreaterThan(0);
  });

  it('announces the result count to a screen reader', () => {
    const { container } = render(
      <CommandPalette open onClose={() => {}} destinations={destinations} onSelect={() => {}} />,
    );
    const live = container.ownerDocument.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toMatch(/4/);
  });

  it('renders nothing while closed', () => {
    render(
      <CommandPalette
        open={false}
        onClose={() => {}}
        destinations={destinations}
        onSelect={() => {}}
      />,
    );
    expect(screen.queryByRole('combobox')).toBeNull();
  });
});

describe('CommandPalette — filtering', () => {
  it('narrows as you type', () => {
    open();
    fireEvent.change(input(), { target: { value: 'rew' } });
    expect(options().map((o) => o.textContent)).toHaveLength(1);
    expect(screen.getByRole('option').textContent).toContain('Rewards');
  });

  it('finds a screen by a keyword its label does not contain', () => {
    open();
    fireEvent.change(input(), { target: { value: 'money' } });
    expect(screen.getByRole('option').textContent).toContain('Shop');
  });

  it('says so when nothing matches, rather than showing an empty list', () => {
    open();
    fireEvent.change(input(), { target: { value: 'zzzz' } });
    expect(options()).toHaveLength(0);
    expect(screen.getByText(/no matches/i)).toBeTruthy();
  });
});

describe('CommandPalette — keyboard', () => {
  it('highlights the first result on open', () => {
    open();
    expect(highlighted()?.textContent).toContain('Dashboard');
  });

  it('moves the highlight with the arrow keys', () => {
    open();
    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    expect(highlighted()?.textContent).toContain('Shop');
    fireEvent.keyDown(input(), { key: 'ArrowUp' });
    expect(highlighted()?.textContent).toContain('Dashboard');
  });

  it('wraps at both ends, so the list has no dead stop', () => {
    open();
    fireEvent.keyDown(input(), { key: 'ArrowUp' });
    expect(highlighted()?.textContent).toContain('Reports');
    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    expect(highlighted()?.textContent).toContain('Dashboard');
  });

  it('marks exactly one option selected', () => {
    open();
    const selected = options().filter((o) => o.getAttribute('aria-selected') === 'true');
    expect(selected).toHaveLength(1);
  });

  it('re-highlights the first result when the query changes', () => {
    // Otherwise the highlight sits on an index that now names a different
    // screen, and Enter opens something the user never looked at.
    open();
    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    fireEvent.change(input(), { target: { value: 'e' } });
    expect(highlighted()).toBe(options()[0]);
  });

  it('selects the highlighted destination on Enter', () => {
    const onSelect = open();
    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ to: '/shop' }));
  });

  it('does nothing on Enter when nothing matches', () => {
    const onSelect = open();
    fireEvent.change(input(), { target: { value: 'zzzz' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('selects on click too, for the half of people who reach for a mouse', () => {
    const onSelect = open();
    fireEvent.click(screen.getAllByRole('option')[2] as HTMLElement);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ to: '/rewards' }));
  });
});

describe('AdminShell — opting into the palette', () => {
  const items: NavItem[] = [{ to: '/', label: 'Dashboard', end: true }];
  const areas: NavArea[] = [
    {
      id: 'economy',
      label: 'Economy',
      items: [
        { to: '/shop', label: 'Shop', keywords: ['money'], group: 'Catalog' },
        { to: '/secrets', label: 'Secrets', cap: 'secret:read' },
      ],
    },
    { id: 'analytics', label: 'Analytics', items: [{ to: '/reports', label: 'Reports' }] },
  ];

  function shell(props: Partial<Parameters<typeof AdminShell>[0]> = {}) {
    return render(
      <MemoryRouter initialEntries={['/shop']}>
        <AdminShell items={items} areas={areas} {...props}>
          <Routes>
            <Route path="/shop" element={<p>shop screen</p>} />
            <Route path="/reports" element={<p>reports screen</p>} />
          </Routes>
        </AdminShell>
      </MemoryRouter>,
    );
  }

  const cmdK = () => fireEvent.keyDown(document, { key: 'k', metaKey: true, bubbles: true });

  it('adds nothing at all when the app does not opt in', () => {
    shell();
    expect(screen.queryByRole('button', { name: /search/i })).toBeNull();
    cmdK();
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('shows a visible affordance, so it is discoverable without documentation', () => {
    // A shortcut only the author knows is not a feature anyone else has.
    shell({ palette: true });
    const trigger = screen.getByRole('button', { name: /search/i });
    expect(trigger.textContent).toMatch(/K/);
  });

  it('opens on the trigger, and on both Cmd-K and Ctrl-K', () => {
    shell({ palette: true });
    fireEvent.click(screen.getByRole('button', { name: /search/i }));
    expect(screen.getByRole('combobox')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });

    cmdK();
    expect(screen.getByRole('combobox')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true, bubbles: true });
    expect(screen.getByRole('combobox')).toBeTruthy();
  });

  it('ignores the shortcut while the user is typing in a field', () => {
    // Cmd-K is a real editor shortcut in a text field, and stealing it there
    // would make the palette actively hostile to writing a post.
    shell({ palette: true });
    const field = document.createElement('input');
    document.body.appendChild(field);
    field.focus();
    fireEvent.keyDown(document, { key: 'k', metaKey: true, bubbles: true });
    expect(screen.queryByRole('combobox')).toBeNull();
    field.remove();
  });

  it('offers every nav destination, area items included', () => {
    shell({ palette: true });
    cmdK();
    const labels = screen.getAllByRole('option').map((o) => o.textContent);
    expect(labels.some((l) => l?.includes('Dashboard'))).toBe(true);
    expect(labels.some((l) => l?.includes('Shop'))).toBe(true);
    expect(labels.some((l) => l?.includes('Reports'))).toBe(true);
  });

  it('shows the area a result lives in', () => {
    shell({ palette: true });
    cmdK();
    const shop = screen.getAllByRole('option').find((o) => o.textContent?.includes('Shop'));
    expect(shop?.textContent).toContain('Economy');
  });

  it('NEVER offers a destination the actor lacks the capability for', () => {
    // The rail and the palette read one list. If they could diverge they
    // eventually would, and the divergence is a 403 in someone's face.
    shell({ palette: true, can: (cap) => cap !== 'secret:read' });
    cmdK();
    const labels = screen.getAllByRole('option').map((o) => o.textContent);
    expect(labels.some((l) => l?.includes('Secrets'))).toBe(false);
    expect(labels.some((l) => l?.includes('Shop'))).toBe(true);
  });

  it('navigates on Enter', () => {
    shell({ palette: true });
    cmdK();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'reports' } });
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
    expect(screen.getByText('reports screen')).toBeTruthy();
  });
});
