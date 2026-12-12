import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Confirm } from '../../ui/Dialog.js';
import { useNotification, serverMessage } from '../../ui/Toasts.js';
import { AdminListScreen } from '../../ui/AdminListScreen.js';
import type { Column, RowAction } from '../../ui/DataTable.js';
import { useListQuery } from '../../ui/listQuery.js';
import { workRequestApi } from './workRequest.api.js';

// Owned thin screen (requires the ui block): a small composition over the
// composites, uniform with every other model's list by construction.
// Diverge by editing THIS file; the composites keep improving underneath.

interface WorkRequestRow {
  id: number;
  title: string;
  state: string;
  result: string | null;
  createdAt: string;
  updatedAt: string;
}

const columns: Column<WorkRequestRow>[] = [
  { key: 'id', header: 'ID', sortable: true },
  { key: 'title', header: 'What was asked', sortable: true },
  { key: 'state', header: 'State' },
  {
    key: 'result',
    header: 'Result',
    render: (r) =>
      r.result && r.result.length > 90 ? `${r.result.slice(0, 90)}…` : (r.result ?? ''),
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
    title: 'Delete this request?',
    message: 'This removes the record for good. It cannot be undone.',
    label: 'Delete',
  },
} as const;

export function WorkRequestList() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const { query, setPage, toggleSort } = useListQuery<'id' | 'title' | 'createdAt' | 'updatedAt'>({
    sortBy: 'id',
    sortDir: 'asc',
  });
  const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'delete'; row: WorkRequestRow } | null>(null);

  const listQuery = { ...query, ...(q !== '' ? { q } : {}) };
  const list = workRequestApi.list.useQuery({
    queryKey: ['workRequests', listQuery],
    queryData: { query: listQuery },
  });

  const refresh = () => {
    setConfirm(null);
    void queryClient.invalidateQueries({ queryKey: ['workRequests'] });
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
  const remove = workRequestApi.remove.useMutation({
    onSuccess: saved('Request deleted'),
    onError: failed("Couldn't delete work request"),
  });

  const open = (row: WorkRequestRow) => void navigate(`/workRequests/${row.id}`);

  const actions = (): RowAction<WorkRequestRow>[] => {
    return [
      { label: 'View', onSelect: open },
      {
        label: 'Delete',
        destructive: true,
        onSelect: (r) => setConfirm({ kind: 'delete', row: r }),
      },
    ];
  };

  return (
    <AdminListScreen<WorkRequestRow>
      title="Work requests"
      columns={columns}
      rows={list.data?.body.items as WorkRequestRow[] | undefined}
      total={list.data?.body.total ?? 0}
      query={query}
      onSort={toggleSort}
      onPage={setPage}
      isPending={list.isPending}
      isError={list.isError}
      onAdd={() => void navigate('/workRequests/new')}
      addLabel="Ask for work"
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
