import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Confirm } from '../../ui/Dialog.js';
import { useNotification, serverMessage } from '../../ui/Toasts.js';
import { AdminListScreen } from '../../ui/AdminListScreen.js';
import type { Column, RowAction } from '../../ui/DataTable.js';
import { useListQuery } from '../../ui/listQuery.js';
import { useRecordNames } from '../../records/RecordPicker.js';
import { connectionApi } from './connection.api.js';

// Owned thin screen (requires the ui block): a small composition over the
// composites, uniform with every other model's list by construction.
// Diverge by editing THIS file; the composites keep improving underneath.

interface ConnectionRow {
  id: number;
  name: string;
  service_id: number;
  kind: string;
  command: string | null;
  organisation_id: number | null;
  createdAt: string;
  updatedAt: string;
}

type NameOf = (id: number | null | undefined) => string;

const columnsWith = (service: NameOf, organisation: NameOf): Column<ConnectionRow>[] => [
  { key: 'name', header: 'Name', sortable: true },
  { key: 'service_id', header: 'Service', render: (r) => service(r.service_id) },
  { key: 'kind', header: 'Reached by' },
  { key: 'command', header: 'Command' },
  {
    key: 'organisation_id',
    header: 'Organisation',
    render: (r) => organisation(r.organisation_id),
  },
  // -- more columns here --
  {
    key: 'createdAt',
    header: 'Created',
    sortable: true,
    render: (r) => new Date(r.createdAt).toLocaleDateString(),
  },
  {
    key: 'updatedAt',
    header: 'Updated',
    sortable: true,
    render: (r) => new Date(r.updatedAt).toLocaleDateString(),
  },
];

const COPY = {
  delete: {
    title: 'Delete this connection?',
    message: 'This removes the record for good. It cannot be undone.',
    label: 'Delete',
  },
} as const;

export function ConnectionList() {
  const columns = columnsWith(useRecordNames('service'), useRecordNames('organisation'));
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const { query, setPage, toggleSort } = useListQuery<'id' | 'name' | 'createdAt' | 'updatedAt'>({
    sortBy: 'id',
    sortDir: 'asc',
  });
  const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'delete'; row: ConnectionRow } | null>(null);

  const listQuery = { ...query, ...(q !== '' ? { q } : {}) };
  const list = connectionApi.list.useQuery({
    queryKey: ['connections', listQuery],
    queryData: { query: listQuery },
  });

  const refresh = () => {
    setConfirm(null);
    void queryClient.invalidateQueries({ queryKey: ['connections'] });
  };
  // Forms get their outcome toast from the form engine; row actions have no
  // form, so they report their own. A failure leaves the confirm dialog open
  // (only refresh closes it), so the action stays retryable.
  const saved = (message: string) => () => {
    refresh();
    addNotification({ message, type: 'success' });
  };
  const failed = (fallback: string) => (error: unknown) => {
    addNotification({ message: serverMessage(error, fallback), type: 'error' });
  };
  const remove = connectionApi.remove.useMutation({
    onSuccess: saved('Connection deleted'),
    onError: failed("Couldn't delete connection"),
  });

  const open = (row: ConnectionRow) => void navigate(`/connections/${row.id}`);
  const edit = (row: ConnectionRow) => void navigate(`/connections/${row.id}/edit`);
  const duplicate = (row: ConnectionRow) => void navigate(`/connections/new?from=${row.id}`);

  const actions = (): RowAction<ConnectionRow>[] => {
    return [
      { label: 'View', onSelect: open },
      { label: 'Edit', onSelect: edit },
      { label: 'Duplicate', onSelect: duplicate },
      {
        label: 'Delete',
        destructive: true,
        onSelect: (r) => setConfirm({ kind: 'delete', row: r }),
      },
    ];
  };

  return (
    <AdminListScreen<ConnectionRow>
      title="Connections"
      columns={columns}
      rows={list.data?.body.items as ConnectionRow[] | undefined}
      total={list.data?.body.total ?? 0}
      query={query}
      onSort={toggleSort}
      onPage={setPage}
      isPending={list.isPending}
      isError={list.isError}
      onAdd={() => void navigate('/connections/new')}
      addLabel="New connection"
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
          title={COPY[confirm.kind].title}
          message={COPY[confirm.kind].message}
          confirmLabel={COPY[confirm.kind].label}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            const id = confirm.row.id;
            remove.mutate({ params: { id } });
          }}
        />
      ) : null}
    </AdminListScreen>
  );
}
