// @vitest-environment jsdom
//
// The Users list against a response shaped like the real one
// (registry .scratch/identity-list-surfaces/02).
//
// identity 0.35.0 took `role_id` off the user — roles became assignments —
// and this screen went on rendering a Role column from it. Every cell read
// "undefined" for five releases, because nothing ever rendered the list
// against what the API actually returns: the row type was a local interface
// cast over the response, and no test looked. The row is now typed from the
// contract, and this test builds its fixture through the contract's own
// schema, so a field the entity loses is a field the fixture loses too.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UserSchema } from '@app/shared/user/user.schemas.js';

const items = [
  {
    id: 1,
    email: 'ada@example.com',
    isLocked: false,
    surfaces: ['admin'],
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-02T00:00:00.000Z',
    auditUser_id: 1,
  },
  {
    id: 2,
    email: 'grace@example.com',
    isLocked: true,
    surfaces: [],
    createdAt: '2026-09-03T00:00:00.000Z',
    updatedAt: '2026-09-03T00:00:00.000Z',
    auditUser_id: 1,
  },
].map((row) => UserSchema.parse(row));

vi.mock('../../tsr.js', () => ({
  tsr: {
    users: {
      list: {
        useQuery: () => ({
          data: { status: 200, body: { items, total: items.length } },
          isPending: false,
          isError: false,
        }),
      },
      remove: { useMutation: () => ({ mutate: vi.fn() }) },
    },
    // Not used by the list any more. Kept so that a screen which DID look
    // roles up would still render here, and fail on what it rendered rather
    // than on a missing mock.
    roles: {
      list: {
        useQuery: () => ({
          data: { status: 200, body: { items: [{ id: 1, name: 'admin' }], total: 1 } },
        }),
      },
    },
  },
}));
vi.mock('../auth/Guarded.js', () => ({ useCan: () => true }));
vi.mock('../../ui/Toasts.js', () => ({
  useNotification: () => ({ addNotification: vi.fn() }),
  serverMessage: (_error: unknown, fallback: string) => fallback,
}));

const { Users } = await import('./Users.js');

function renderUsers() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Users />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(cleanup);

describe('Users list', () => {
  it('renders every user the API returns', () => {
    renderUsers();
    expect(screen.getByText('ada@example.com')).toBeTruthy();
    expect(screen.getByText('grace@example.com')).toBeTruthy();
  });

  it('never renders a cell the response has no value for', () => {
    renderUsers();
    const table = screen.getByRole('table');
    expect(within(table).queryByText('undefined')).toBeNull();
    expect(within(table).queryByText('NaN')).toBeNull();
  });

  it('has no Role column — roles are assignments, and live on the user', () => {
    renderUsers();
    const headers = screen.getAllByRole('columnheader').map((th) => th.textContent?.trim());
    expect(headers).not.toContain('Role');
  });
});
