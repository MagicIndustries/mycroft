import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Confirm } from '../../ui/Dialog.js';
import { useNotification, serverMessage } from '../../ui/Toasts.js';
import { AdminListScreen } from '../../ui/AdminListScreen.js';
import type { Column, RowAction } from '../../ui/DataTable.js';
import { useListQuery } from '../../ui/listQuery.js';
import { modelOptionApi } from '../modelOption/modelOption.api.js';
import { modelPreferenceApi } from './modelPreference.api.js';

// Owned thin screen (requires the ui block): a small composition over the
// composites, uniform with every other model's list by construction.
// Diverge by editing THIS file; the composites keep improving underneath.

interface ModelPreferenceRow {
  id: number;
  purpose: string;
  tier: number;
  model_id: number;
  status: string;
  basis: string;
  createdAt: string;
  updatedAt: string;
}

const columns: Column<ModelPreferenceRow>[] = [
  { key: 'id', header: 'ID', sortable: true },
  { key: 'purpose', header: 'Work' },
  { key: 'tier', header: 'Tier' },
  { key: 'model_id', header: 'Model' },
  { key: 'status', header: 'Status' },
  { key: 'basis', header: 'Basis' },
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

export function ModelPreferenceList() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const { query, setPage, toggleSort } = useListQuery<'id' | 'createdAt' | 'updatedAt'>({
    sortBy: 'id',
    sortDir: 'asc',
  });
  const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'delete'; row: ModelPreferenceRow } | null>(null);

  const listQuery = { ...query, ...(q !== '' ? { q } : {}) };
  const list = modelPreferenceApi.list.useQuery({
    queryKey: ['modelPreferences', listQuery],
    queryData: { query: listQuery },
  });

  // The models' names, to show in place of their numbers. The page size is the
  // list ceiling: the catalogue is a handful of rows.
  const models = modelOptionApi.list.useQuery({
    queryKey: ['modelOptions', 'names'],
    queryData: { query: { page: 1, pageSize: 200, sortBy: 'id', sortDir: 'asc' } },
  });
  const names = new Map(
    models.data?.status === 200 ? models.data.body.items.map((m) => [m.id, m.name]) : [],
  );
  const shown = columns.map((column) =>
    column.key === 'model_id'
      ? {
          ...column,
          render: (row: ModelPreferenceRow) => names.get(row.model_id) ?? `model ${row.model_id}`,
        }
      : column,
  );

  const refresh = () => {
    setConfirm(null);
    void queryClient.invalidateQueries({ queryKey: ['modelPreferences'] });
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
  const remove = modelPreferenceApi.remove.useMutation({
    onSuccess: saved('ModelPreference deleted'),
    onError: failed("Couldn't delete model preference"),
  });

  const open = (row: ModelPreferenceRow) => void navigate(`/modelPreferences/${row.id}`);
  const edit = (row: ModelPreferenceRow) => void navigate(`/modelPreferences/${row.id}/edit`);
  const duplicate = (row: ModelPreferenceRow) =>
    void navigate(`/modelPreferences/new?from=${row.id}`);

  const actions = (): RowAction<ModelPreferenceRow>[] => {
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
    <AdminListScreen<ModelPreferenceRow>
      title="ModelPreferences"
      columns={shown}
      rows={list.data?.body.items as ModelPreferenceRow[] | undefined}
      total={list.data?.body.total ?? 0}
      query={query}
      onSort={toggleSort}
      onPage={setPage}
      isPending={list.isPending}
      isError={list.isError}
      onAdd={() => void navigate('/modelPreferences/new')}
      addLabel="New modelPreference"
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
