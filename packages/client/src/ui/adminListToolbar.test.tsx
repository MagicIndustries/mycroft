// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { AdminListScreen } from './AdminListScreen.js';

// The header's `toolbar` slot. A discriminated table needs a filter that
// reaches the SERVER, and the header had room for a search box and a
// show-deleted switch and nothing else. Composing the control above an
// untouched screen works but cannot sit in the header; re-implementing the
// owned wrapper to add a slot opts every list on that surface out of every
// future fix to this screen.

interface Row {
  id: number;
  name: string;
}

const base = {
  title: 'Designs',
  columns: [{ key: 'name' as const, header: 'Name', render: (r: Row) => r.name }],
  rows: [{ id: 1, name: 'one' }] as Row[],
  total: 1,
  query: { page: 1, pageSize: 25, sortBy: 'name', sortDir: 'asc' as const },
  onSort: () => {},
  onPage: () => {},
  isPending: false,
  isError: false,
};

afterEach(cleanup);

describe('AdminListScreen toolbar slot', () => {
  it('renders what it is given in the header', () => {
    render(<AdminListScreen {...base} toolbar={<button type="button">Origin: any</button>} />);
    expect(screen.getByRole('button', { name: 'Origin: any' })).toBeTruthy();
  });

  // The slot is additive: a list that passes no toolbar has to render exactly
  // as it did before, which is what makes this safe for every existing screen.
  it('changes nothing when no toolbar is passed', () => {
    render(<AdminListScreen {...base} />);
    expect(screen.getByRole('heading', { name: 'Designs' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Origin: any' })).toBeNull();
  });

  it('sits between the search box and the show-deleted switch', () => {
    render(
      <AdminListScreen
        {...base}
        onSearch={() => {}}
        showDeleted={false}
        onToggleDeleted={() => {}}
        toolbar={<button type="button">Origin: any</button>}
      />,
    );
    const header = screen.getByRole('heading', { name: 'Designs' }).parentElement!;
    const order = [
      ...header.querySelectorAll('input[type="search"], button, input[role="switch"]'),
    ];
    const names = order.map((el) =>
      el.tagName === 'BUTTON'
        ? 'toolbar'
        : (el as HTMLInputElement).type === 'search'
          ? 'search'
          : 'switch',
    );
    expect(names).toEqual(['search', 'toolbar', 'switch']);
  });
});
