import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Confirm } from '../../ui/Dialog.js';
import { useNotification, serverMessage } from '../../ui/Toasts.js';
import { AdminListScreen } from '../../ui/AdminListScreen.js';
import type { Column, RowAction } from '../../ui/DataTable.js';
import { useListQuery } from '../../ui/listQuery.js';
import { Pill, type PillTone } from '../../ui/RecordView.js';
import { riskRuleApi } from './riskRule.api.js';

// Owned thin screen (requires the ui block): a small composition over the
// composites, uniform with every other model's list by construction.
// Diverge by editing THIS file; the composites keep improving underneath.

// The rules that decide which actions are high risk and what check each needs
// before it runs. They are looked through in rank order and the first that
// matches decides, so an exemption (check "none") has to rank before the rule
// it carves out of. A rule Mycroft proposed does nothing until it is activated.

interface RiskRuleRow {
  id: number;
  name: string;
  rank: number;
  category: string;
  tool: string | null;
  pattern: string;
  check: string;
  status: 'active' | 'proposed' | 'retired';
  source: string;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
}

const columns: Column<RiskRuleRow>[] = [
  { key: 'rank', header: 'Rank' },
  {
    key: 'name',
    header: 'Rule',
    sortable: true,
    render: (r) => (
      <span>
        {r.name}
        {r.reason ? (
          <span className="block max-w-xl whitespace-normal text-xs text-muted-foreground">
            {r.reason}
          </span>
        ) : null}
      </span>
    ),
  },
  { key: 'category', header: 'Kind', render: (r) => r.category.replace(/_/g, ' ') },
  { key: 'check', header: 'Check', render: (r) => CHECK[r.check] ?? r.check },
  {
    key: 'status',
    header: 'Status',
    render: (r) => <Pill tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Pill>,
  },
  { key: 'source', header: 'From', render: (r) => SOURCE[r.source] ?? r.source },
  // -- more columns here --
  {
    key: 'updatedAt',
    header: 'Updated',
    sortable: true,
    render: (r) => new Date(r.updatedAt).toLocaleDateString(),
  },
];

const CHECK: Record<string, string> = {
  operator: 'You approve',
  agent: 'Independent agent',
  tests: 'Test command',
  analyzer: 'An analyzer, then you',
  none: 'Exempt',
};
const STATUS: Record<RiskRuleRow['status'], { label: string; tone: PillTone }> = {
  active: { label: 'Active', tone: 'success' },
  proposed: { label: 'Proposed', tone: 'warning' },
  retired: { label: 'Retired', tone: 'muted' },
};
const SOURCE: Record<string, string> = {
  operator: 'You',
  mycroft: 'Mycroft',
  seed: 'Starting rule',
};

const COPY = {
  delete: {
    title: 'Delete this record?',
    message: 'This removes the record for good. It cannot be undone.',
    label: 'Delete',
  },
} as const;

export function RiskRuleList() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const { query, setPage, toggleSort } = useListQuery<'id' | 'name' | 'createdAt' | 'updatedAt'>({
    sortBy: 'id',
    sortDir: 'asc',
  });
  const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'delete'; row: RiskRuleRow } | null>(null);

  // Every rule on one page: the order matters, and it is rank order.
  const listQuery = { ...query, pageSize: 200, ...(q !== '' ? { q } : {}) };
  const list = riskRuleApi.list.useQuery({
    queryKey: ['riskRules', listQuery],
    queryData: { query: listQuery },
  });

  // Shown in the order they are looked through, whatever the server sorted by.
  const rows = (list.data?.body.items as unknown as RiskRuleRow[] | undefined)
    ?.slice()
    .sort((a, b) => a.rank - b.rank || a.id - b.id);

  const refresh = () => {
    setConfirm(null);
    void queryClient.invalidateQueries({ queryKey: ['riskRules'] });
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
  const remove = riskRuleApi.remove.useMutation({
    onSuccess: saved('RiskRule deleted'),
    onError: failed("Couldn't delete risk rule"),
  });

  const open = (row: RiskRuleRow) => void navigate(`/riskRules/${row.id}`);
  const edit = (row: RiskRuleRow) => void navigate(`/riskRules/${row.id}/edit`);
  const duplicate = (row: RiskRuleRow) => void navigate(`/riskRules/new?from=${row.id}`);

  const setStatus = riskRuleApi.update.useMutation({
    onSuccess: saved('Rule updated'),
    onError: failed("Couldn't update the rule"),
  });
  const mark = (status: RiskRuleRow['status']) => (row: RiskRuleRow) =>
    setStatus.mutate({ params: { id: row.id }, body: { status } });

  const actions = (row: RiskRuleRow): RowAction<RiskRuleRow>[] => {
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
    <AdminListScreen<RiskRuleRow>
      title="Risk rules"
      columns={columns}
      rows={rows}
      total={list.data?.body.total ?? 0}
      query={query}
      onSort={toggleSort}
      onPage={setPage}
      isPending={list.isPending}
      isError={list.isError}
      onAdd={() => void navigate('/riskRules/new')}
      addLabel="New rule"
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
