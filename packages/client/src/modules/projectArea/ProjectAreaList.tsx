import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Confirm } from '../../ui/Dialog.js';
import { useNotification, serverMessage } from '../../ui/Toasts.js';
import { AdminListScreen } from '../../ui/AdminListScreen.js';
import type { Column, RowAction } from '../../ui/DataTable.js';
import { useListQuery } from '../../ui/listQuery.js';
import { projectAreaApi } from './projectArea.api.js';

// Owned thin screen (requires the ui block): a small composition over the
// composites, uniform with every other model's list by construction.
// Diverge by editing THIS file; the composites keep improving underneath.

interface ProjectAreaRow {
  id: number;
  project_id: number;
  repo_id: number;
  path: string;
  what: string;
  source: string;
  status: string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

const columns: Column<ProjectAreaRow>[] = [
  { key: 'id', header: 'ID', sortable: true },
  { key: 'project_id', header: 'Project' },
  { key: 'repo_id', header: 'Repo' },
  { key: 'path', header: 'Path' },
  { key: 'what', header: 'What' },
  { key: 'status', header: 'Status' },
  { key: 'source', header: 'Found by' },
  { key: 'note', header: 'Why', render: (r) => r.note ?? '' },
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

export function ProjectAreaList() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const { query, setPage, toggleSort } = useListQuery<'id' | 'createdAt' | 'updatedAt'>({
    sortBy: 'id',
    sortDir: 'asc',
  });
  const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'delete'; row: ProjectAreaRow } | null>(null);

  const listQuery = { ...query, ...(q !== '' ? { q } : {}) };
  const list = projectAreaApi.list.useQuery({
    queryKey: ['projectAreas', listQuery],
    queryData: { query: listQuery },
  });

  const refresh = () => {
    setConfirm(null);
    void queryClient.invalidateQueries({ queryKey: ['projectAreas'] });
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
  const remove = projectAreaApi.remove.useMutation({
    onSuccess: saved('ProjectArea deleted'),
    onError: failed("Couldn't delete project area"),
  });

  const open = (row: ProjectAreaRow) => void navigate(`/projectAreas/${row.id}`);
  const edit = (row: ProjectAreaRow) => void navigate(`/projectAreas/${row.id}/edit`);
  const duplicate = (row: ProjectAreaRow) => void navigate(`/projectAreas/new?from=${row.id}`);

  const actions = (): RowAction<ProjectAreaRow>[] => {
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
    <AdminListScreen<ProjectAreaRow>
      title="ProjectAreas"
      columns={columns}
      rows={list.data?.body.items as ProjectAreaRow[] | undefined}
      total={list.data?.body.total ?? 0}
      query={query}
      onSort={toggleSort}
      onPage={setPage}
      isPending={list.isPending}
      isError={list.isError}
      onAdd={() => void navigate('/projectAreas/new')}
      addLabel="New projectArea"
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
