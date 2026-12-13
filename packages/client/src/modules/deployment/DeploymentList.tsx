import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Confirm } from '../../ui/Dialog.js';
import { useNotification, serverMessage } from '../../ui/Toasts.js';
import { AdminListScreen } from '../../ui/AdminListScreen.js';
import type { Column, RowAction } from '../../ui/DataTable.js';
import { useListQuery } from '../../ui/listQuery.js';
import { useRecordNames } from '../../records/RecordPicker.js';
import { DEPLOY_STATE } from './state.js';
import { deploymentApi } from './deployment.api.js';

// Owned thin screen (requires the ui block): a small composition over the
// composites, uniform with every other model's list by construction.
// Diverge by editing THIS file; the composites keep improving underneath.

interface DeploymentRow {
  id: number;
  target_id: number;
  ref: string;
  state: string;
  fromSession_id: number | null;
  createdAt: string;
  updatedAt: string;
}

type NameOf = (id: number | null | undefined) => string;

const columnsWith = (target: NameOf): Column<DeploymentRow>[] => [
  { key: 'id', header: 'No.', sortable: true },
  { key: 'target_id', header: 'Target', render: (r) => target(r.target_id) },
  { key: 'ref', header: 'What' },
  { key: 'state', header: 'State', render: (r) => DEPLOY_STATE[r.state]?.label ?? r.state },
  {
    key: 'fromSession_id',
    header: 'Asked by',
    render: (r) => (r.fromSession_id ? 'A session' : 'You'),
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

export function DeploymentList() {
  const columns = columnsWith(useRecordNames('deployTarget'));
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const { query, setPage, toggleSort } = useListQuery<'id' | 'createdAt' | 'updatedAt'>({
    sortBy: 'id',
    sortDir: 'desc',
  });
  const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'delete'; row: DeploymentRow } | null>(null);

  const listQuery = { ...query, ...(q !== '' ? { q } : {}) };
  const list = deploymentApi.list.useQuery({
    queryKey: ['deployments', listQuery],
    queryData: { query: listQuery },
  });

  const refresh = () => {
    setConfirm(null);
    void queryClient.invalidateQueries({ queryKey: ['deployments'] });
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
  const remove = deploymentApi.remove.useMutation({
    onSuccess: saved('Deployment deleted'),
    onError: failed("Couldn't delete deployment"),
  });

  const open = (row: DeploymentRow) => void navigate(`/deployments/${row.id}`);

  const actions = (): RowAction<DeploymentRow>[] => {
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
    <AdminListScreen<DeploymentRow>
      title="Deployments"
      columns={columns}
      rows={list.data?.body.items as DeploymentRow[] | undefined}
      total={list.data?.body.total ?? 0}
      query={query}
      onSort={toggleSort}
      onPage={setPage}
      isPending={list.isPending}
      isError={list.isError}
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
