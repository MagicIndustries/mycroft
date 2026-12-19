import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Confirm } from '../../ui/Dialog.js';
import { useNotification, serverMessage } from '../../ui/Toasts.js';
import { AdminListScreen } from '../../ui/AdminListScreen.js';
import type { Column, RowAction } from '../../ui/DataTable.js';
import { useListQuery } from '../../ui/listQuery.js';
import { quotaReadingApi } from './quotaReading.api.js';

// Owned thin screen (requires the ui block): a small composition over the
// composites, uniform with every other model's list by construction.
// Diverge by editing THIS file; the composites keep improving underneath.

interface QuotaReadingRow {
  id: number;
  account_id: number;
  period: string;
  usedPercent: number;
  resetsAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const columns: Column<QuotaReadingRow>[] = [
  { key: 'id', header: 'ID', sortable: true },
  { key: 'account_id', header: 'Account' },
  { key: 'period', header: 'Window' },
  { key: 'usedPercent', header: 'Used', render: (r) => `${r.usedPercent}%` },
  {
    key: 'resetsAt',
    header: 'Starts again',
    render: (r) => (r.resetsAt ? new Date(r.resetsAt).toLocaleString() : ''),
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
    title: 'Delete this record?',
    message: 'This removes the record for good. It cannot be undone.',
    label: 'Delete',
  },
} as const;

export function QuotaReadingList() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const { query, setPage, toggleSort } = useListQuery<'id' | 'createdAt' | 'updatedAt'>({
    sortBy: 'id',
    sortDir: 'asc',
  });
  const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'delete'; row: QuotaReadingRow } | null>(null);

  const listQuery = { ...query, ...(q !== '' ? { q } : {}) };
  const list = quotaReadingApi.list.useQuery({
    queryKey: ['quotaReadings', listQuery],
    queryData: { query: listQuery },
  });

  const refresh = () => {
    setConfirm(null);
    void queryClient.invalidateQueries({ queryKey: ['quotaReadings'] });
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
  const remove = quotaReadingApi.remove.useMutation({
    onSuccess: saved('QuotaReading deleted'),
    onError: failed("Couldn't delete quota reading"),
  });

  const open = (row: QuotaReadingRow) => void navigate(`/quotaReadings/${row.id}`);
  const edit = (row: QuotaReadingRow) => void navigate(`/quotaReadings/${row.id}/edit`);
  const duplicate = (row: QuotaReadingRow) => void navigate(`/quotaReadings/new?from=${row.id}`);

  const actions = (): RowAction<QuotaReadingRow>[] => {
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
    <AdminListScreen<QuotaReadingRow>
      title="QuotaReadings"
      columns={columns}
      rows={list.data?.body.items as QuotaReadingRow[] | undefined}
      total={list.data?.body.total ?? 0}
      query={query}
      onSort={toggleSort}
      onPage={setPage}
      isPending={list.isPending}
      isError={list.isError}
      onAdd={() => void navigate('/quotaReadings/new')}
      addLabel="New quotaReading"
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
