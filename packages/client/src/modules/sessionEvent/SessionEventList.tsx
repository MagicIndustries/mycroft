import { useState } from 'react';
import { useNavigate } from 'react-router';
import { AdminListScreen } from '../../ui/AdminListScreen.js';
import type { Column, RowAction } from '../../ui/DataTable.js';
import { useListQuery } from '../../ui/listQuery.js';
import { sessionEventApi } from './sessionEvent.api.js';

// Owned thin screen (requires the ui block): a small composition over the
// composites, uniform with every other model's list by construction.
// Diverge by editing THIS file; the composites keep improving underneath.

interface SessionEventRow {
  id: number;
  createdAt: string;
}

const columns: Column<SessionEventRow>[] = [
  { key: 'id', header: 'ID', sortable: true },
  // -- more columns here --
  {
    key: 'createdAt',
    header: 'Created',
    sortable: true,
    render: (r) => new Date(r.createdAt).toLocaleDateString(),
  },
];

export function SessionEventList() {
  const navigate = useNavigate();
  const { query, setPage, toggleSort } = useListQuery<'id' | 'createdAt'>({
    sortBy: 'id',
    sortDir: 'asc',
  });
  const [q, setQ] = useState('');

  const listQuery = { ...query, ...(q !== '' ? { q } : {}) };
  const list = sessionEventApi.list.useQuery({
    queryKey: ['sessionEvents', listQuery],
    queryData: { query: listQuery },
  });

  const open = (row: SessionEventRow) => void navigate(`/sessionEvents/${row.id}`);

  const actions = (): RowAction<SessionEventRow>[] => {
    return [{ label: 'View', onSelect: open }];
  };

  return (
    <AdminListScreen<SessionEventRow>
      title="SessionEvents"
      columns={columns}
      rows={list.data?.body.items as SessionEventRow[] | undefined}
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
