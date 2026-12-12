import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Confirm } from '../../ui/Dialog.js';
import { useNotification, serverMessage } from '../../ui/Toasts.js';
import { AdminListScreen } from '../../ui/AdminListScreen.js';
import type { Column, RowAction } from '../../ui/DataTable.js';
import { useListQuery } from '../../ui/listQuery.js';
import { instructionPartApi } from './instructionPart.api.js';

// Owned thin screen (requires the ui block): a small composition over the
// composites, uniform with every other model's list by construction.
// Diverge by editing THIS file; the composites keep improving underneath.

interface InstructionPartRow {
  id: number;
  name: string;
  title: string;
  kind: string;
  layer: string;
  scope: string | null;
  version: number;
  retiredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const columns: Column<InstructionPartRow>[] = [
  { key: 'name', header: 'Name', sortable: true },
  { key: 'title', header: 'Title' },
  { key: 'kind', header: 'Kind' },
  {
    key: 'layer',
    header: 'Applies to',
    render: (r) => (r.scope ? `${r.layer}: ${r.scope}` : r.layer),
  },
  {
    key: 'version',
    header: 'Version',
    render: (r) => (r.retiredAt ? 'Retired' : String(r.version)),
  },
  // -- more columns here --
  {
    key: 'updatedAt',
    header: 'Updated',
    sortable: true,
    render: (r) => new Date(r.updatedAt).toLocaleDateString(),
  },
];

const COPY = {
  delete: {
    title: 'Delete this part?',
    message:
      'This removes the part and cannot be undone. A part a session has been given cannot be deleted.',
    label: 'Delete',
  },
} as const;

export function InstructionPartList() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const { query, setPage, toggleSort } = useListQuery<'id' | 'name' | 'createdAt' | 'updatedAt'>({
    sortBy: 'id',
    sortDir: 'asc',
  });
  const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'delete'; row: InstructionPartRow } | null>(null);

  const listQuery = { ...query, ...(q !== '' ? { q } : {}) };
  const list = instructionPartApi.list.useQuery({
    queryKey: ['instructionParts', listQuery],
    queryData: { query: listQuery },
  });

  const refresh = () => {
    setConfirm(null);
    void queryClient.invalidateQueries({ queryKey: ['instructionParts'] });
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
  const remove = instructionPartApi.remove.useMutation({
    onSuccess: saved('InstructionPart deleted'),
    onError: failed("Couldn't delete instruction part"),
  });

  const open = (row: InstructionPartRow) => void navigate(`/instructionParts/${row.id}`);
  const edit = (row: InstructionPartRow) => void navigate(`/instructionParts/${row.id}/edit`);
  const duplicate = (row: InstructionPartRow) =>
    void navigate(`/instructionParts/new?from=${row.id}`);

  const actions = (): RowAction<InstructionPartRow>[] => {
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
    <AdminListScreen<InstructionPartRow>
      title="InstructionParts"
      columns={columns}
      rows={list.data?.body.items as InstructionPartRow[] | undefined}
      total={list.data?.body.total ?? 0}
      query={query}
      onSort={toggleSort}
      onPage={setPage}
      isPending={list.isPending}
      isError={list.isError}
      onAdd={() => void navigate('/instructionParts/new')}
      addLabel="New instructionPart"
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
