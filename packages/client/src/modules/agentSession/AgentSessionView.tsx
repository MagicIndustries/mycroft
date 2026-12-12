import type { ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';
import { isRecordField, RecordName, recordFieldLabel } from '../../records/RecordPicker.js';
import {
  AgentSessionSchema,
  type AgentSession,
} from '@app/shared/agentSession/agentSession.schemas.js';
import { fieldsFromSchema, type Field } from '../../ui/fields.js';
import {
  RecordView,
  Section,
  ViewFieldGrid,
  ViewField,
  Empty,
  IdChip,
  Pill,
  formatWhen,
} from '../../ui/RecordView.js';
import { AuditStrip } from '../../ui/AuditStrip.js';
import { UserChipById } from '../user/UserChipById.js';
import { Button } from '../../components/ui/button.js';
import { agentSessionApi } from './agentSession.api.js';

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
  if (isRecordField(field.name)) return <RecordName field={field.name} id={Number(value)} />;
  if (field.input === 'json') {
    return <pre className="whitespace-pre-wrap text-[13px]">{JSON.stringify(value, null, 2)}</pre>;
  }
  if (field.input === 'date') return formatWhen(value as string | Date);
  return String(value);
}

export function AgentSessionView() {
  const navigate = useNavigate();
  const { id } = useParams();
  const recordId = Number(id);
  const query = agentSessionApi.get.useQuery({
    queryKey: ['agentSession', recordId],
    queryData: { params: { id: recordId } },
  });

  if (query.isPending) return <p>Loading…</p>;
  const row = query.data?.body as AgentSession | undefined;
  if (!row) return <p>Not found.</p>;

  const fields = fieldsFromSchema(AgentSessionSchema).filter(
    (field) => !HIDDEN_FIELDS.includes(field.name),
  );
  const record = row as unknown as Record<string, unknown>;

  return (
    <RecordView
      backTo="/agentSessions"
      backLabel="AgentSessions"
      title={row.title ?? `#${row.id}`}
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
      actions={<Button onClick={() => void navigate(`/agentSessions/${row.id}/edit`)}>Edit</Button>}
    >
      <Section title="Details">
        <ViewFieldGrid>
          {fields.map((field) =>
            field.input === 'switch' ? (
              <ViewField
                key={field.name}
                label={isRecordField(field.name) ? recordFieldLabel(field.name) : field.label}
              >
                <Pill tone={record[field.name] ? 'success' : 'muted'}>
                  {record[field.name] ? 'Yes' : 'No'}
                </Pill>
              </ViewField>
            ) : (
              <ViewField
                key={field.name}
                label={isRecordField(field.name) ? recordFieldLabel(field.name) : field.label}
              >
                {fieldValue(field, record[field.name])}
              </ViewField>
            ),
          )}
        </ViewFieldGrid>
      </Section>
    </RecordView>
  );
}
