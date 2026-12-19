import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Confirm } from '../../ui/Dialog.js';
import { useNotification, serverMessage } from '../../ui/Toasts.js';
import { AdminListScreen } from '../../ui/AdminListScreen.js';
import type { Column, RowAction } from '../../ui/DataTable.js';
import { useListQuery } from '../../ui/listQuery.js';
import { Link } from 'react-router';
import { Pill, type PillTone } from '../../ui/RecordView.js';
import { riskCheckApi } from './riskCheck.api.js';

const RecordLink = ({ to }: { to: string }) => (
  <Link className="underline" to={to}>
    {to.split('/').pop()}
  </Link>
);

// Owned thin screen (requires the ui block): a small composition over the
// composites, uniform with every other model's list by construction.
// Diverge by editing THIS file; the composites keep improving underneath.

// Every action a risk rule held, newest first: what it was, which check it
// got, how that ended and who decided.

interface RiskCheckRow {
  id: number;
  session_id: number;
  rule_id: number | null;
  tool: string;
  action: string;
  check: string;
  verdict: 'pending' | 'allowed' | 'denied' | 'timeout';
  decidedBy: string | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

const VERDICT: Record<RiskCheckRow['verdict'], { label: string; tone: PillTone }> = {
  pending: { label: 'Waiting', tone: 'warning' },
  allowed: { label: 'Let through', tone: 'success' },
  denied: { label: 'Refused', tone: 'destructive' },
  timeout: { label: 'Not answered', tone: 'muted' },
};
const BY: Record<string, string> = {
  operator: 'you',
  agent: 'independent agent',
  tests: 'test command',
  analyzer: "Mycroft's analyzer",
};

const columns: Column<RiskCheckRow>[] = [
  {
    key: 'createdAt',
    header: 'When',
    sortable: true,
    render: (r) => new Date(r.createdAt).toLocaleString(),
  },
  {
    key: 'verdict',
    header: 'Outcome',
    render: (r) => (
      <span>
        <Pill tone={VERDICT[r.verdict].tone}>{VERDICT[r.verdict].label}</Pill>
        {r.decidedBy ? (
          <span className="ml-2 text-xs text-muted-foreground">
            by {BY[r.decidedBy] ?? r.decidedBy}
          </span>
        ) : null}
      </span>
    ),
  },
  {
    key: 'action',
    header: 'Action',
    render: (r) => (
      <span className="block max-w-2xl whitespace-normal">
        <span className="break-all font-mono text-xs">{r.action}</span>
        {r.note ? (
          <span className="block whitespace-pre-wrap text-xs text-muted-foreground">{r.note}</span>
        ) : null}
      </span>
    ),
  },
  {
    key: 'rule_id',
    header: 'Rule',
    render: (r) => (r.rule_id === null ? '' : <RecordLink to={`/riskRules/${r.rule_id}`} />),
  },
  // -- more columns here --
];

const COPY = {
  delete: {
    title: 'Delete this record?',
    message: 'This removes the record for good. It cannot be undone.',
    label: 'Delete',
  },
} as const;

export function RiskCheckList() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const { query, setPage, toggleSort } = useListQuery<'id' | 'createdAt' | 'updatedAt'>({
    sortBy: 'id',
    sortDir: 'desc',
  });
  const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'delete'; row: RiskCheckRow } | null>(null);

  const listQuery = { ...query, ...(q !== '' ? { q } : {}) };
  const list = riskCheckApi.list.useQuery({
    queryKey: ['riskChecks', listQuery],
    queryData: { query: listQuery },
  });

  const refresh = () => {
    setConfirm(null);
    void queryClient.invalidateQueries({ queryKey: ['riskChecks'] });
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
  const remove = riskCheckApi.remove.useMutation({
    onSuccess: saved('RiskCheck deleted'),
    onError: failed("Couldn't delete risk check"),
  });

  const open = (row: RiskCheckRow) => void navigate(`/riskChecks/${row.id}`);
  const edit = (row: RiskCheckRow) => void navigate(`/riskChecks/${row.id}/edit`);
  const duplicate = (row: RiskCheckRow) => void navigate(`/riskChecks/new?from=${row.id}`);

  const actions = (): RowAction<RiskCheckRow>[] => {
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
    <AdminListScreen<RiskCheckRow>
      title="Risk checks"
      columns={columns}
      rows={list.data?.body.items as unknown as RiskCheckRow[] | undefined}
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
