import { useState } from 'react';
import { useNavigate } from 'react-router';
import { AdminListScreen } from '../../ui/AdminListScreen.js';
import type { Column, RowAction } from '../../ui/DataTable.js';
import { useListQuery } from '../../ui/listQuery.js';
import { ownCallApi } from './ownCall.api.js';

// Owned thin screen (requires the ui block): a small composition over the
// composites, uniform with every other model's list by construction.
// Diverge by editing THIS file; the composites keep improving underneath.

interface OwnCallRow {
  id: number;
  job: string;
  model: string;
  ok: boolean;
  durationMs: number;
  tokensInput: number;
  tokensCacheWrite: number;
  tokensCacheRead: number;
  tokensOutput: number;
  costMicros: number | null;
  error: string | null;
  thread_id: number | null;
  createdAt: string;
  updatedAt: string;
}

const count = (n: number) => n.toLocaleString();
const dollars = (micros: number) => (micros / 1_000_000).toFixed(4);

const columns: Column<OwnCallRow>[] = [
  { key: 'id', header: 'ID', sortable: true },
  {
    key: 'createdAt',
    header: 'When',
    sortable: true,
    render: (r) => new Date(r.createdAt).toLocaleString(),
  },
  { key: 'job', header: 'Job' },
  {
    key: 'thread_id',
    header: 'For thread',
    render: (r) => (r.thread_id === null ? '' : `t${r.thread_id}`),
  },
  { key: 'model', header: 'Model' },
  { key: 'ok', header: 'Worked', render: (r) => (r.ok ? 'yes' : `no: ${r.error ?? ''}`) },
  {
    key: 'tokensInput',
    header: 'Sent',
    // Everything the model was sent: fresh, written to the cache, and re-read from it.
    render: (r) => count(r.tokensInput + r.tokensCacheWrite + r.tokensCacheRead),
  },
  { key: 'tokensCacheRead', header: 'Of it re-read', render: (r) => count(r.tokensCacheRead) },
  { key: 'tokensOutput', header: 'Written', render: (r) => count(r.tokensOutput) },
  {
    key: 'costMicros',
    header: 'List price (US$)',
    render: (r) => (r.costMicros === null ? '' : dollars(r.costMicros)),
  },
  { key: 'durationMs', header: 'Took', render: (r) => `${(r.durationMs / 1000).toFixed(1)}s` },
];

export function OwnCallList() {
  const navigate = useNavigate();
  const { query, setPage, toggleSort } = useListQuery<'id' | 'createdAt' | 'updatedAt'>({
    sortBy: 'id',
    sortDir: 'desc',
  });
  const [q, setQ] = useState('');

  const listQuery = { ...query, ...(q !== '' ? { q } : {}) };
  const list = ownCallApi.list.useQuery({
    queryKey: ['ownCalls', listQuery],
    queryData: { query: listQuery },
  });

  const open = (row: OwnCallRow) => void navigate(`/ownCalls/${row.id}`);

  const actions = (): RowAction<OwnCallRow>[] => {
    return [{ label: 'View', onSelect: open }];
  };

  return (
    <AdminListScreen<OwnCallRow>
      title="Mycroft's own model calls"
      columns={columns}
      rows={list.data?.body.items as OwnCallRow[] | undefined}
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
    ></AdminListScreen>
  );
}
