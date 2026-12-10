import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Confirm } from '../../ui/Dialog.js';
import { useNotification, serverMessage } from '../../ui/Toasts.js';
import { AdminListScreen } from '../../ui/AdminListScreen.js';
import type { Column, RowAction } from '../../ui/DataTable.js';
import { useListQuery } from '../../ui/listQuery.js';
import { modelOptionApi } from './modelOption.api.js';

// Owned thin screen (requires the ui block): a small composition over the
// composites, uniform with every other model's list by construction.
// Diverge by editing THIS file; the composites keep improving underneath.

interface ModelOptionRow {
  id: number;
  name: string;
  createdAt: string;
  updatedAt: string;
}

const columns: Column<ModelOptionRow>[] = [
  { key: 'id', header: 'ID', sortable: true },
  { key: 'name', header: 'Name', sortable: true },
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

export function ModelOptionList() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const { query, setPage, toggleSort } = useListQuery<'id' | 'name' | 'createdAt' | 'updatedAt'>({
    sortBy: 'id',
    sortDir: 'asc',
  });
  const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'delete'; row: ModelOptionRow } | null>(null);

  const listQuery = { ...query, ...(q !== '' ? { q } : {}) };
  const list = modelOptionApi.list.useQuery({
    queryKey: ['modelOptions', listQuery],
    queryData: { query: listQuery },
  });

  const refresh = () => {
    setConfirm(null);
    void queryClient.invalidateQueries({ queryKey: ['modelOptions'] });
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
  const remove = modelOptionApi.remove.useMutation({
    onSuccess: saved('ModelOption deleted'),
    onError: failed("Couldn't delete model option"),
  });

  const open = (row: ModelOptionRow) => void navigate(`/modelOptions/${row.id}`);
  const edit = (row: ModelOptionRow) => void navigate(`/modelOptions/${row.id}/edit`);
  const duplicate = (row: ModelOptionRow) => void navigate(`/modelOptions/new?from=${row.id}`);

  const actions = (): RowAction<ModelOptionRow>[] => {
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
    <AdminListScreen<ModelOptionRow>
      title="ModelOptions"
      columns={columns}
      rows={list.data?.body.items as ModelOptionRow[] | undefined}
      total={list.data?.body.total ?? 0}
      query={query}
      onSort={toggleSort}
      onPage={setPage}
      isPending={list.isPending}
      isError={list.isError}
      onAdd={() => void navigate('/modelOptions/new')}
      addLabel="New modelOption"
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
