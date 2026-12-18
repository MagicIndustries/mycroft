import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Confirm } from '../../ui/Dialog.js';
import { useNotification, serverMessage } from '../../ui/Toasts.js';
import { AdminListScreen } from '../../ui/AdminListScreen.js';
import type { Column, RowAction } from '../../ui/DataTable.js';
import { useListQuery } from '../../ui/listQuery.js';
import { RecordName } from '../../records/RecordPicker.js';
import { Pill, type PillTone } from '../../ui/RecordView.js';
import { termApi } from './term.api.js';

// Owned thin screen (requires the ui block): a small composition over the
// composites, uniform with every other model's list by construction.
// Diverge by editing THIS file; the composites keep improving underneath.

// The words the operator uses for each project. A prompt that uses one is
// filed under that project by rule, with no model asked. Terms Mycroft has
// proposed do nothing until they are activated here.

interface TermRow {
  id: number;
  term: string;
  project_id: number;
  status: 'active' | 'proposed' | 'retired';
  source: string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

const STATUS: Record<TermRow['status'], { label: string; tone: PillTone }> = {
  active: { label: 'Active', tone: 'success' },
  proposed: { label: 'Proposed', tone: 'warning' },
  retired: { label: 'Retired', tone: 'muted' },
};
const SOURCE: Record<string, string> = {
  operator: 'You',
  mycroft: 'Mycroft',
  imported: 'From an alias',
};

const columns: Column<TermRow>[] = [
  {
    key: 'term',
    header: 'Term',
    sortable: true,
    render: (r) => (
      <span>
        {r.term}
        {r.note ? (
          <span className="block max-w-xl whitespace-normal text-xs text-muted-foreground">
            {r.note}
          </span>
        ) : null}
      </span>
    ),
  },
  {
    key: 'project_id',
    header: 'Means',
    render: (r) => <RecordName field="project_id" id={r.project_id} />,
  },
  {
    key: 'status',
    header: 'Status',
    render: (r) => <Pill tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Pill>,
  },
  { key: 'source', header: 'From', render: (r) => SOURCE[r.source] ?? r.source },
  // -- more columns here --
];

const COPY = {
  delete: {
    title: 'Delete this record?',
    message: 'This removes the record for good. It cannot be undone.',
    label: 'Delete',
  },
} as const;

export function TermList() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const { query, setPage, toggleSort } = useListQuery<'id' | 'createdAt' | 'updatedAt'>({
    sortBy: 'id',
    sortDir: 'asc',
  });
  const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'delete'; row: TermRow } | null>(null);

  const listQuery = { ...query, ...(q !== '' ? { q } : {}) };
  const list = termApi.list.useQuery({
    queryKey: ['terms', listQuery],
    queryData: { query: listQuery },
  });

  const refresh = () => {
    setConfirm(null);
    void queryClient.invalidateQueries({ queryKey: ['terms'] });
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
  const remove = termApi.remove.useMutation({
    onSuccess: saved('Term deleted'),
    onError: failed("Couldn't delete term"),
  });

  const open = (row: TermRow) => void navigate(`/terms/${row.id}`);
  const edit = (row: TermRow) => void navigate(`/terms/${row.id}/edit`);
  const duplicate = (row: TermRow) => void navigate(`/terms/new?from=${row.id}`);

  const setStatus = termApi.update.useMutation({
    onSuccess: saved('Term updated'),
    onError: failed("Couldn't update the term"),
  });
  const mark = (status: TermRow['status']) => (row: TermRow) =>
    setStatus.mutate({ params: { id: row.id }, body: { status } });

  const actions = (row: TermRow): RowAction<TermRow>[] => {
    return [
      ...(row.status === 'active'
        ? [{ label: 'Retire', onSelect: mark('retired') }]
        : [{ label: 'Activate', onSelect: mark('active') }]),
      ...(row.status === 'proposed' ? [{ label: 'Turn down', onSelect: mark('retired') }] : []),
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
    <AdminListScreen<TermRow>
      title="Terms"
      columns={columns}
      rows={list.data?.body.items as unknown as TermRow[] | undefined}
      total={list.data?.body.total ?? 0}
      query={query}
      onSort={toggleSort}
      onPage={setPage}
      isPending={list.isPending}
      isError={list.isError}
      onAdd={() => void navigate('/terms/new')}
      addLabel="New term"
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
