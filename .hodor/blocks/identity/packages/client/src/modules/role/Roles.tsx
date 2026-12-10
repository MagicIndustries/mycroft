import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { AdminListScreen } from '../../ui/AdminListScreen.js';
import { Confirm } from '../../ui/Dialog.js';
import type { Column, RowAction } from '../../ui/DataTable.js';
import { useListQuery } from '../../ui/listQuery.js';
import { useNotification, serverMessage } from '../../ui/Toasts.js';
import { tsr } from '../../tsr.js';
import { useActor } from '../auth/Guarded.js';
import { UnheldCapabilities } from './UnheldCapabilities.js';

interface RoleRow {
  id: number;
  name: string;
  capabilities: string[];
}

export function Roles() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const { query, setPage, toggleSort } = useListQuery<'id' | 'name'>({
    sortBy: 'id',
    sortDir: 'asc',
  });
  const [q, setQ] = useState('');
  const listQuery = { ...query, ...(q !== '' ? { q } : {}) };
  const roles = tsr.roles.list.useQuery({
    queryKey: ['roles', listQuery],
    queryData: { query: listQuery },
  });
  const actor = useActor();
  const superuser = actor?.all === true;
  const [confirm, setConfirm] = useState<RoleRow | null>(null);
  const remove = tsr.roles.remove.useMutation({
    onSuccess: () => {
      setConfirm(null);
      void queryClient.invalidateQueries({ queryKey: ['roles'] });
      addNotification({ message: 'Role deleted', type: 'success' });
    },
    // This screen already closed the dialog on failure; keep that, but say
    // why it closed rather than leaving the row silently still there.
    onError: (error: unknown) => {
      setConfirm(null);
      addNotification({ message: serverMessage(error, "Couldn't delete role"), type: 'error' });
    },
  });
  const editable = (row: RoleRow) => superuser && !row.capabilities.includes('*');
  const open = (row: RoleRow) => {
    if (editable(row)) void navigate(`/roles/${row.id}`);
  };
  const actions = (row: RoleRow): RowAction<RoleRow>[] =>
    editable(row)
      ? [
          { label: 'Edit', onSelect: open },
          { label: 'Delete', destructive: true, onSelect: setConfirm },
        ]
      : [];

  const columns: Column<RoleRow>[] = [
    { key: 'id', header: 'ID', sortable: true },
    {
      key: 'name',
      header: 'Name',
      sortable: true,
      render: (r) =>
        superuser && !r.capabilities.includes('*') ? (
          <Link className="underline-offset-2 hover:underline" to={`/roles/${r.id}`}>
            {r.name}
          </Link>
        ) : (
          r.name
        ),
    },
    {
      key: 'capabilities',
      header: 'Capabilities',
      render: (r) =>
        r.capabilities.includes('*') ? (
          <span className="text-muted-foreground">superuser — everything</span>
        ) : (
          `${r.capabilities.length} granted`
        ),
    },
  ];

  return (
    <AdminListScreen<RoleRow>
      title="Roles"
      columns={columns}
      rows={roles.data?.body.items as RoleRow[] | undefined}
      total={roles.data?.body.total ?? 0}
      query={query}
      onSort={toggleSort}
      onPage={setPage}
      isPending={roles.isPending}
      isError={roles.isError}
      onAdd={superuser ? () => void navigate('/roles/new') : undefined}
      addLabel="New role"
      onSearch={(value) => {
        setQ(value);
        setPage(1);
      }}
      onRowOpen={open}
      rowActions={actions}
    >
      {/* identity 0.29.0's held-by-no-role report. It lives here, under the
          roles table, because this is where the gap gets closed — and a key
          declared `reserved` on its action is listed apart rather than
          counted as a defect. */}
      <UnheldCapabilities />
      {confirm ? (
        <Confirm
          open
          title={`Delete role "${confirm.name}"?`}
          message="This removes the role for good (refused while any user still holds it). It cannot be undone."
          confirmLabel="Delete"
          onCancel={() => setConfirm(null)}
          onConfirm={() => remove.mutate({ params: { id: confirm.id } })}
        />
      ) : null}
    </AdminListScreen>
  );
}
