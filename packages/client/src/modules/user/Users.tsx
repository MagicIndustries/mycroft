import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Confirm } from '../../ui/Dialog.js';
import type { RowAction } from '../../ui/DataTable.js';
import { AdminListScreen } from '../../ui/AdminListScreen.js';
import type { Column } from '../../ui/DataTable.js';
import { useListQuery } from '../../ui/listQuery.js';
import { useNotification, serverMessage } from '../../ui/Toasts.js';
import type { User } from '@app/shared/user/user.schemas.js';
import { tsr } from '../../tsr.js';
import { useCan } from '../auth/Guarded.js';

// The row IS the contract's entity, not a local restatement of it. A local
// interface cast over the response is how this screen kept rendering
// `role_id` from identity 0.35.0 on, after the field was removed: the cast
// told typecheck the field was there. Typed from the contract, a column for a
// field the API no longer returns is a compile error (Column.key is keyof Row).
// The `as UserRow[]` on `rows` below is now a no-op, since both sides are the
// contract's type. It stays so the line merges cleanly into apps that wrapped
// this screen for the invites README's InviteUsersLink.
//
// No Role column: a user holds several roles, as assignments, and the list
// deliberately doesn't carry them (see user.contract.base.ts — one query per
// row). They're on the user's own screen.
type UserRow = User;

export function Users() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const { query, setPage, toggleSort } = useListQuery<'id' | 'email' | 'createdAt' | 'updatedAt'>({
    sortBy: 'id',
    sortDir: 'asc',
  });
  const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState<UserRow | null>(null);
  const listQuery = { ...query, ...(q !== '' ? { q } : {}) };
  const list = tsr.users.list.useQuery({
    queryKey: ['users', listQuery],
    queryData: { query: listQuery },
  });
  const remove = tsr.users.remove.useMutation({
    onSuccess: () => {
      setConfirm(null);
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      addNotification({ message: 'User deleted', type: 'success' });
    },
    // The dialog stays open on failure, so the delete is retryable.
    onError: (error: unknown) => {
      addNotification({ message: serverMessage(error, "Couldn't delete user"), type: 'error' });
    },
  });
  const columns: Column<UserRow>[] = [
    { key: 'id', header: 'ID', sortable: true },
    {
      key: 'email',
      header: 'Email',
      render: (r) => (
        <Link className="underline-offset-2 hover:underline" to={`/users/${r.id}`}>
          {r.email}
        </Link>
      ),
    },
    { key: 'isLocked', header: 'Locked', render: (r) => (r.isLocked ? 'yes' : '') },
    {
      key: 'createdAt',
      header: 'Created',
      sortable: true,
      render: (r) => new Date(r.createdAt).toLocaleDateString(),
    },
  ];

  const canCreate = useCan('user:create');
  const canUpdate = useCan('user:update');
  const canDelete = useCan('user:delete');
  const open = (row: UserRow) => {
    if (canUpdate) void navigate(`/users/${row.id}`);
  };
  const actions = (_row: UserRow): RowAction<UserRow>[] => [
    ...(canUpdate ? [{ label: 'Edit', onSelect: open }] : []),
    ...(canDelete
      ? [{ label: 'Delete', destructive: true, onSelect: (r: UserRow) => setConfirm(r) }]
      : []),
  ];
  return (
    <AdminListScreen<UserRow>
      title="Users"
      columns={columns}
      rows={list.data?.body.items as UserRow[] | undefined}
      total={list.data?.body.total ?? 0}
      query={query}
      onSort={toggleSort}
      onPage={setPage}
      isPending={list.isPending}
      isError={list.isError}
      {...(canCreate ? { onAdd: () => void navigate('/users/new'), addLabel: 'New user' } : {})}
      onSearch={(value) => {
        setQ(value);
        setPage(1);
      }}
      onRowOpen={open}
      rowActions={actions}
    >
      {confirm ? (
        <Confirm
          open
          title={`Delete ${confirm.email}?`}
          message="This removes the user account for good. It cannot be undone."
          confirmLabel="Delete"
          onCancel={() => setConfirm(null)}
          onConfirm={() => remove.mutate({ params: { id: confirm.id } })}
        />
      ) : null}
    </AdminListScreen>
  );
}
