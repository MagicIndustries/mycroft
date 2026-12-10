// @vitest-environment jsdom
//
// Group folding (registry .scratch/app-shell-components/09). Two bugs, one
// cause — folding was a `useState` seeded once from `defaultCollapsedGroups`:
//
// 1. a group folded by default hid the row for the page you were on, so the
//    rail showed nothing selected and gave no hint where you were;
// 2. a person's folding was forgotten on every reload, while the rail's own
//    collapse and the pins were remembered.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router';
import type { ComponentProps } from 'react';
import { AdminShell } from './AdminShell.js';
import { useAdminNav } from './adminNav.store.js';
import { useAdminNavGroups } from './adminNavGroups.store.js';

type ShellProps = ComponentProps<typeof AdminShell>;
type NavItem = NonNullable<ShellProps['items']>[number];

afterEach(() => {
  cleanup();
  useAdminNav.getState().setCollapsed(false);
  useAdminNavGroups.setState({ folded: {} });
});

const items: NavItem[] = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/posts', label: 'Posts', group: 'Content' },
  { to: '/runs', label: 'Runs', group: 'Operations' },
  { to: '/workers', label: 'Workers', group: 'Operations' },
];

/** Lets a test navigate the way the palette or an in-page link would. */
function GoTo({ to }: { to: string }) {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(to)}>
      go {to}
    </button>
  );
}

function shell(at: string, props: Partial<ShellProps> = {}) {
  return render(
    <MemoryRouter initialEntries={[at]}>
      <AdminShell items={items} defaultCollapsedGroups={['Operations']} {...props}>
        <GoTo to="/runs" />
        <GoTo to="/posts" />
      </AdminShell>
    </MemoryRouter>,
  );
}

const header = (group: string) => screen.getByRole('button', { name: group });
const isOpen = (group: string) => header(group).getAttribute('aria-expanded') === 'true';

describe('AdminShell — a folded group never hides the current page', () => {
  it('starts a default-collapsed group folded when you are elsewhere', () => {
    shell('/posts');
    expect(isOpen('Operations')).toBe(false);
    expect(screen.queryByRole('link', { name: 'Runs' })).toBeNull();
  });

  it('opens it on arrival at a route inside it, and the row is lit', () => {
    shell('/runs');
    expect(isOpen('Operations')).toBe(true);
    expect(screen.getByRole('link', { name: 'Runs' }).getAttribute('aria-current')).toBe('page');
  });

  it('opens it when you navigate into it after mount', () => {
    shell('/posts');
    fireEvent.click(screen.getByRole('button', { name: 'go /runs' }));
    expect(isOpen('Operations')).toBe(true);
  });

  it('opens it over a stored fold too', () => {
    useAdminNavGroups.setState({ folded: { Operations: true } });
    shell('/runs');
    expect(isOpen('Operations')).toBe(true);
  });

  it('still lets you fold it by hand while you are there', () => {
    shell('/runs');
    fireEvent.click(header('Operations'));
    expect(isOpen('Operations')).toBe(false);
  });

  it('opens it again on the next arrival after a hand fold', () => {
    shell('/runs');
    fireEvent.click(header('Operations'));
    fireEvent.click(screen.getByRole('button', { name: 'go /posts' }));
    fireEvent.click(screen.getByRole('button', { name: 'go /runs' }));
    expect(isOpen('Operations')).toBe(true);
  });

  it('falls back to its default once you leave, if you never touched it', () => {
    shell('/runs');
    fireEvent.click(screen.getByRole('button', { name: 'go /posts' }));
    expect(isOpen('Operations')).toBe(false);
  });
});

describe('AdminShell — folding is remembered', () => {
  it('remembers a group you opened, across a remount', () => {
    shell('/posts');
    fireEvent.click(header('Operations'));
    cleanup();
    shell('/posts');
    expect(isOpen('Operations')).toBe(true);
  });

  it('remembers a group you folded, across a remount', () => {
    shell('/');
    fireEvent.click(header('Content'));
    cleanup();
    shell('/');
    expect(isOpen('Content')).toBe(false);
  });

  it('stores only what you touched, so a changed default still reaches everyone else', () => {
    shell('/');
    fireEvent.click(header('Content'));
    expect(useAdminNavGroups.getState().folded).toEqual({ Content: true });
  });

  it('starts every group open with no defaults and nothing stored, as before', () => {
    shell('/', { defaultCollapsedGroups: undefined });
    expect(isOpen('Content')).toBe(true);
    expect(isOpen('Operations')).toBe(true);
  });
});
