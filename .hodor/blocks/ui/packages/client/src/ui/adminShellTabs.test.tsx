// @vitest-environment jsdom
//
// A destination's sub-screens as tabs (registry
// .scratch/app-shell-components/08): one rail row for several screens, a
// strip above the page on each of them, `can` applied per tab, and each tab
// its own palette destination. The pure matching rules are in navTabs.test.ts;
// this is what a person sees.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { ComponentProps } from 'react';
import { AdminShell } from './AdminShell.js';
import { useAdminNav } from './adminNav.store.js';

type ShellProps = ComponentProps<typeof AdminShell>;
type NavItem = NonNullable<ShellProps['items']>[number];

afterEach(() => {
  cleanup();
  useAdminNav.getState().setCollapsed(false);
});

const items: NavItem[] = [
  { to: '/', label: 'Dashboard', end: true },
  {
    to: '/brickies',
    label: 'Brickies',
    group: 'Ops',
    tabs: [
      { to: '/brickies', label: 'Browse', cap: 'brickie:inspect' },
      { to: '/brickies/exports', label: 'Exports', cap: 'brickie-export:run' },
      { to: '/brickies/rebuilds', label: 'Rebuilds', cap: 'brickie-rebuild:run' },
    ],
  },
  { to: '/runs', label: 'Runs', group: 'Ops' },
];

function shell(props: Partial<ShellProps> = {}, at = '/brickies/exports') {
  return render(
    <MemoryRouter initialEntries={[at]}>
      <AdminShell items={items} {...props}>
        <p>content</p>
      </AdminShell>
    </MemoryRouter>,
  );
}

const strip = () => screen.queryByRole('navigation', { name: 'Brickies' });
const railRow = (name: string) =>
  within(screen.getByRole('list', { name: 'Ops' })).queryByRole('link', { name });

describe('AdminShell — tabs', () => {
  it('gives the rail ONE row for a tabbed item, not a row per tab', () => {
    shell();
    expect(railRow('Brickies')).toBeTruthy();
    expect(railRow('Exports')).toBeNull();
  });

  it('lights that row on a tab other than the one it points at', () => {
    shell();
    expect(railRow('Brickies')?.getAttribute('aria-current')).toBe('page');
  });

  it('lights it on a detail route beneath a tab too', () => {
    shell({}, '/brickies/rebuilds/42');
    expect(railRow('Brickies')?.getAttribute('aria-current')).toBe('page');
  });

  it('points the row at the first tab', () => {
    shell();
    expect(railRow('Brickies')?.getAttribute('href')).toBe('/brickies');
  });

  it('renders the strip above the page, named after its item, with the current tab marked', () => {
    shell();
    const nav = strip();
    expect(nav).toBeTruthy();
    const links = within(nav as HTMLElement).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['Browse', 'Exports', 'Rebuilds']);
    expect(
      within(nav as HTMLElement)
        .getByRole('link', { name: 'Exports' })
        .getAttribute('aria-current'),
    ).toBe('page');
    expect(
      within(nav as HTMLElement)
        .getByRole('link', { name: 'Browse' })
        .getAttribute('aria-current'),
    ).toBeNull();
  });

  it('renders the strip in the shell, outside the page column', () => {
    const { container } = shell();
    const nav = strip() as HTMLElement;
    expect(nav.parentElement).toBe(container.querySelector('main'));
    expect(nav.contains(screen.getByText('content'))).toBe(false);
  });

  it('renders no strip on a route no tab owns', () => {
    shell({}, '/runs');
    expect(strip()).toBeNull();
  });

  it('moves between tabs by following a strip link', () => {
    shell();
    fireEvent.click(within(strip() as HTMLElement).getByRole('link', { name: 'Rebuilds' }));
    expect(
      within(strip() as HTMLElement)
        .getByRole('link', { name: 'Rebuilds' })
        .getAttribute('aria-current'),
    ).toBe('page');
  });
});

describe('AdminShell — tabs and `can`', () => {
  const can =
    (...caps: string[]) =>
    (cap: string) =>
      caps.includes(cap);

  it('drops the tabs the actor cannot open and points the row at the first they can', () => {
    shell({ can: can('brickie-export:run', 'brickie-rebuild:run') });
    expect(railRow('Brickies')?.getAttribute('href')).toBe('/brickies/exports');
    const labels = within(strip() as HTMLElement)
      .getAllByRole('link')
      .map((l) => l.textContent);
    expect(labels).toEqual(['Exports', 'Rebuilds']);
  });

  it('drops the row when no tab survives', () => {
    shell({ can: can() }, '/runs');
    expect(railRow('Brickies')).toBeNull();
  });

  it('renders no strip when only one tab survives', () => {
    shell({ can: can('brickie-export:run') });
    expect(strip()).toBeNull();
    expect(railRow('Brickies')?.getAttribute('href')).toBe('/brickies/exports');
  });

  it('filters nothing while the actor is pending', () => {
    shell({ can: can(), capsPending: true });
    expect(within(strip() as HTMLElement).getAllByRole('link')).toHaveLength(3);
  });
});

describe('AdminShell — tabs in the palette', () => {
  it('lists each tab as its own destination under its parent', () => {
    shell({ palette: true });
    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'exports' } });
    const first = screen.getAllByRole('option')[0] as HTMLElement;
    expect(first.textContent).toContain('Exports');
    expect(first.textContent).toContain('Brickies');
  });
});
