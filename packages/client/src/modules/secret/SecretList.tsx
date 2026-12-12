import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Confirm } from '../../ui/Dialog.js';
import { useNotification, serverMessage } from '../../ui/Toasts.js';
import { AdminListScreen } from '../../ui/AdminListScreen.js';
import type { Column, RowAction } from '../../ui/DataTable.js';
import { useListQuery } from '../../ui/listQuery.js';
import { useRecordNames } from '../../records/RecordPicker.js';
import { secretApi } from './secret.api.js';

// Owned thin screen (requires the ui block): a small composition over the
// composites, uniform with every other model's list by construction.
// Diverge by editing THIS file; the composites keep improving underneath.

interface SecretRow {
  id: number;
  name: string;
  service_id: number;
  level: string;
  environment_id: number | null;
  organisation_id: number | null;
  provider: string;
  rotatedAt: string | null;
  retiredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

type NameOf = (id: number | null | undefined) => string;

const columnsWith = (
  service: NameOf,
  environment: NameOf,
  organisation: NameOf,
): Column<SecretRow>[] => [
  { key: 'name', header: 'Name', sortable: true },
  { key: 'service_id', header: 'Service', render: (r) => service(r.service_id) },
  { key: 'level', header: 'Level' },
  {
    key: 'environment_id',
    header: 'Environment',
    render: (r) => environment(r.environment_id) || 'any',
  },
  {
    key: 'organisation_id',
    header: 'Organisation',
    render: (r) => organisation(r.organisation_id),
  },
  { key: 'provider', header: 'Held by' },
  {
    key: 'rotatedAt',
    header: 'Rotated',
    render: (r) =>
      r.retiredAt
        ? `Retired ${new Date(r.retiredAt).toLocaleDateString()}`
        : r.rotatedAt
          ? new Date(r.rotatedAt).toLocaleDateString()
          : 'Never',
  },
  // -- more columns here --
  {
    key: 'createdAt',
    header: 'Created',
    sortable: true,
    render: (r) => new Date(r.createdAt).toLocaleDateString(),
  },
];

const COPY = {
  retire: {
    title: 'Retire this secret?',
    message:
      'Mycroft gives up the value and keeps the record and its usage log. No session can use it again. The credential itself still works until you revoke it at the service.',
    label: 'Retire',
  },
  delete: {
    title: 'Delete this secret?',
    message:
      'Mycroft forgets the value and the record for good. A secret that has been granted or used cannot be deleted; retire it instead.',
    label: 'Delete',
  },
} as const;

export function SecretList() {
  const columns = columnsWith(
    useRecordNames('service'),
    useRecordNames('environment'),
    useRecordNames('organisation'),
  );
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const { query, setPage, toggleSort } = useListQuery<'id' | 'name' | 'createdAt' | 'updatedAt'>({
    sortBy: 'id',
    sortDir: 'asc',
  });
  const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'delete' | 'retire'; row: SecretRow } | null>(
    null,
  );

  const listQuery = { ...query, ...(q !== '' ? { q } : {}) };
  const list = secretApi.list.useQuery({
    queryKey: ['secrets', listQuery],
    queryData: { query: listQuery },
  });

  const refresh = () => {
    setConfirm(null);
    void queryClient.invalidateQueries({ queryKey: ['secrets'] });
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
  const remove = secretApi.remove.useMutation({
    onSuccess: saved('Secret deleted'),
    onError: failed("Couldn't delete secret"),
  });

  const retire = secretApi.retire.useMutation({
    onSuccess: saved('Secret retired'),
    onError: failed("Couldn't retire secret"),
  });

  const open = (row: SecretRow) => void navigate(`/secrets/${row.id}`);
  const edit = (row: SecretRow) => void navigate(`/secrets/${row.id}/edit`);
  const rotate = (row: SecretRow) => void navigate(`/secrets/${row.id}/rotate`);

  const actions = (): RowAction<SecretRow>[] => {
    return [
      { label: 'View', onSelect: open },
      { label: 'Edit', onSelect: edit },
      { label: 'Rotate', onSelect: rotate },
      { label: 'Retire', onSelect: (r) => setConfirm({ kind: 'retire', row: r }) },
      {
        label: 'Delete',
        destructive: true,
        onSelect: (r) => setConfirm({ kind: 'delete', row: r }),
      },
    ];
  };

  return (
    <AdminListScreen<SecretRow>
      title="Secrets"
      columns={columns}
      rows={list.data?.body.items as SecretRow[] | undefined}
      total={list.data?.body.total ?? 0}
      query={query}
      onSort={toggleSort}
      onPage={setPage}
      isPending={list.isPending}
      isError={list.isError}
      onAdd={() => void navigate('/secrets/new')}
      addLabel="New secret"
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
            if (confirm.kind === 'retire') retire.mutate({ params: { id } });
            else remove.mutate({ params: { id } });
          }}
        />
      ) : null}
    </AdminListScreen>
  );
}
