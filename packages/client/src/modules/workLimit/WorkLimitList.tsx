import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Confirm } from '../../ui/Dialog.js';
import { useNotification, serverMessage } from '../../ui/Toasts.js';
import { AdminListScreen } from '../../ui/AdminListScreen.js';
import type { Column, RowAction } from '../../ui/DataTable.js';
import { useListQuery } from '../../ui/listQuery.js';
import type { WorkLimitKind } from '@app/shared/workLimit/workLimit.constants.js';
import { workLimitApi } from './workLimit.api.js';

// Owned thin screen (requires the ui block): a small composition over the
// composites, uniform with every other model's list by construction.
// Diverge by editing THIS file; the composites keep improving underneath.

interface WorkLimitRow {
  id: number;
  name: string;
  kind: WorkLimitKind;
  amount: number;
  status: string;
  createdAt: string;
  updatedAt: string;
}

// What each kind of limit counts, in words.
const KIND_WORDS: Record<WorkLimitKind, string> = {
  sessions_working: 'sessions working at once',
  sessions_per_thread: 'sessions under one thread before a split asks you',
  split_depth: 'how deep session splits start by themselves',
  tokens_per_thread:
    'new tokens (not re-reads) one thread and its splits may use before asking you',
  node_load_percent: 'node load (% of its cores) at which no new session starts',
  node_memory_free_gb: 'GB of memory the node must have free for a new session to start',
  session_context_tokens:
    'tokens of conversation past which a session is replaced by a fresh one with a handover',
};

const columns: Column<WorkLimitRow>[] = [
  { key: 'id', header: 'ID', sortable: true },
  { key: 'name', header: 'Name', sortable: true },
  { key: 'kind', header: 'Limits', render: (r) => KIND_WORDS[r.kind] },
  { key: 'amount', header: 'Amount', render: (r) => r.amount.toLocaleString('en-GB') },
  { key: 'status', header: 'Status' },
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

export function WorkLimitList() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const { query, setPage, toggleSort } = useListQuery<'id' | 'name' | 'createdAt' | 'updatedAt'>({
    sortBy: 'id',
    sortDir: 'asc',
  });
  const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'delete'; row: WorkLimitRow } | null>(null);

  const listQuery = { ...query, ...(q !== '' ? { q } : {}) };
  const list = workLimitApi.list.useQuery({
    queryKey: ['workLimits', listQuery],
    queryData: { query: listQuery },
  });

  const refresh = () => {
    setConfirm(null);
    void queryClient.invalidateQueries({ queryKey: ['workLimits'] });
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
  const remove = workLimitApi.remove.useMutation({
    onSuccess: saved('WorkLimit deleted'),
    onError: failed("Couldn't delete work limit"),
  });

  const open = (row: WorkLimitRow) => void navigate(`/workLimits/${row.id}`);
  const edit = (row: WorkLimitRow) => void navigate(`/workLimits/${row.id}/edit`);
  const duplicate = (row: WorkLimitRow) => void navigate(`/workLimits/new?from=${row.id}`);

  const actions = (): RowAction<WorkLimitRow>[] => {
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
    <AdminListScreen<WorkLimitRow>
      title="WorkLimits"
      columns={columns}
      rows={list.data?.body.items as WorkLimitRow[] | undefined}
      total={list.data?.body.total ?? 0}
      query={query}
      onSort={toggleSort}
      onPage={setPage}
      isPending={list.isPending}
      isError={list.isError}
      onAdd={() => void navigate('/workLimits/new')}
      addLabel="New workLimit"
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
