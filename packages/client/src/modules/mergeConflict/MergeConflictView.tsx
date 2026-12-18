import type { ReactNode } from 'react';
import { useNavigate, useParams, Link } from 'react-router';
import {
  MergeConflictSchema,
  type MergeConflict,
} from '@app/shared/mergeConflict/mergeConflict.schemas.js';
import { fieldsFromSchema, type Field } from '../../ui/fields.js';
import {
  RecordView,
  Section,
  ViewFieldGrid,
  ViewField,
  Empty,
  IdChip,
  formatWhen,
} from '../../ui/RecordView.js';
import { AuditStrip } from '../../ui/AuditStrip.js';
import { UserChipById } from '../user/UserChipById.js';
import { Button } from '../../components/ui/button.js';
import { mergeConflictApi } from './mergeConflict.api.js';

// Owned thin screen (requires the ui block's view kit): fieldsFromSchema
// derives one row per schema field — the same derivation SchemaForm uses —
// so a field added to the model shows up here without touching this file.
// HIDDEN_FIELDS below drops the columns the chrome around the grid already
// shows, and a ref field renders as a link to the referenced record's own
// view.

// id sits in the IdChip beside the title; createdAt/updatedAt sit in the
// audit strip's subtitle when the model carries one; the actor columns render
// there too, as a person rather than a raw id; and deletedAt can never be
// true on a row this screen even reaches — `get` 404s a soft-deleted row
// before it renders (see .scratch/record-view/issues/02). Listing any of
// the five again in the grid would just duplicate chrome the screen
// already shows.
const HIDDEN_FIELDS = ['id', 'createdAt', 'updatedAt', 'deletedAt', 'createdBy', 'updatedBy'];

function fieldValue(field: Field, value: unknown): ReactNode {
  if (value === null || value === undefined) return <Empty />;
  if (field.name === 'thread_id') {
    return <Link to={`/threads/${String(value)}`}>{String(value)}</Link>;
  }
  if (field.name === 'folder_id') {
    return <Link to={`/projectFolders/${String(value)}`}>{String(value)}</Link>;
  }
  if (field.name === 'worktree_id') {
    return <Link to={`/threadWorktrees/${String(value)}`}>{String(value)}</Link>;
  }
  if (field.name === 'otherThread_id') {
    return <Link to={`/threads/${String(value)}`}>{String(value)}</Link>;
  }
  if (field.name === 'reportedBy_id') {
    return <Link to={`/agentSessions/${String(value)}`}>{String(value)}</Link>;
  }
  if (field.name === 'decision_id') {
    return <Link to={`/decisions/${String(value)}`}>{String(value)}</Link>;
  }
  if (field.input === 'json') {
    return <pre className="whitespace-pre-wrap text-[13px]">{JSON.stringify(value, null, 2)}</pre>;
  }
  if (field.input === 'date') return formatWhen(value as string | Date);
  return String(value);
}

export function MergeConflictView() {
  const navigate = useNavigate();
  const { id } = useParams();
  const recordId = Number(id);
  const query = mergeConflictApi.get.useQuery({
    queryKey: ['mergeConflict', recordId],
    queryData: { params: { id: recordId } },
  });

  if (query.isPending) return <p>Loading…</p>;
  const row = query.data?.body as MergeConflict | undefined;
  if (!row) return <p>Not found.</p>;

  const fields = fieldsFromSchema(MergeConflictSchema).filter(
    (field) => !HIDDEN_FIELDS.includes(field.name),
  );
  const record = row as unknown as Record<string, unknown>;

  return (
    <RecordView
      backTo="/mergeConflicts"
      backLabel="MergeConflicts"
      title={`#${row.id}`}
      titleExtras={<IdChip>#{row.id}</IdChip>}
      subtitle={
        <AuditStrip
          entries={[
            { label: 'Created', at: row.createdAt, userId: row.createdBy },
            { label: 'Updated', at: row.updatedAt, userId: row.updatedBy },
          ]}
          renderUser={(userId) => <UserChipById userId={userId} />}
        />
      }
      actions={
        <Button onClick={() => void navigate(`/mergeConflicts/${row.id}/edit`)}>Edit</Button>
      }
    >
      <Section title="Details">
        <ViewFieldGrid>
          {fields.map((field) => (
            <ViewField key={field.name} label={field.label}>
              {fieldValue(field, record[field.name])}
            </ViewField>
          ))}
        </ViewFieldGrid>
      </Section>
    </RecordView>
  );
}
