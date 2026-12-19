import { useState } from 'react';
import { useNavigate } from 'react-router';
import { AdminListScreen } from '../../ui/AdminListScreen.js';
import type { Column, RowAction } from '../../ui/DataTable.js';
import { useListQuery } from '../../ui/listQuery.js';
import { nodeLoadApi } from './nodeLoad.api.js';

// Owned thin screen (requires the ui block): a small composition over the
// composites, uniform with every other model's list by construction.
// Diverge by editing THIS file; the composites keep improving underneath.

interface NodeLoadRow {
  id: number;
  machine_id: number;
  cores: number;
  loadPercent: number;
  memoryTotalMb: number;
  memoryAvailableMb: number | null;
  sessionsWorking: number;
  createdAt: string;
  updatedAt: string;
}

const gb = (mb: number) => (mb / 1024).toFixed(1);

const columns: Column<NodeLoadRow>[] = [
  { key: 'id', header: 'ID', sortable: true },
  {
    key: 'createdAt',
    header: 'Read',
    sortable: true,
    render: (r) => new Date(r.createdAt).toLocaleString(),
  },
  { key: 'machine_id', header: 'Machine' },
  // The one-minute load average against the machine's cores.
  { key: 'loadPercent', header: 'Load (% of cores)' },
  { key: 'cores', header: 'Cores' },
  {
    key: 'memoryAvailableMb',
    header: 'Memory free (GB)',
    render: (r) => (r.memoryAvailableMb === null ? 'not known' : gb(r.memoryAvailableMb)),
  },
  { key: 'memoryTotalMb', header: 'Memory (GB)', render: (r) => gb(r.memoryTotalMb) },
  { key: 'sessionsWorking', header: 'Sessions working' },
];

export function NodeLoadList() {
  const navigate = useNavigate();
  const { query, setPage, toggleSort } = useListQuery<'id' | 'createdAt' | 'updatedAt'>({
    sortBy: 'id',
    sortDir: 'desc',
  });
  const [q, setQ] = useState('');

  const listQuery = { ...query, ...(q !== '' ? { q } : {}) };
  const list = nodeLoadApi.list.useQuery({
    queryKey: ['nodeLoads', listQuery],
    queryData: { query: listQuery },
  });

  const open = (row: NodeLoadRow) => void navigate(`/nodeLoads/${row.id}`);

  const actions = (): RowAction<NodeLoadRow>[] => {
    return [{ label: 'View', onSelect: open }];
  };

  return (
    <AdminListScreen<NodeLoadRow>
      title="Node load readings"
      columns={columns}
      rows={list.data?.body.items as NodeLoadRow[] | undefined}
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
