import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { Decision } from '@app/shared/decision/decision.schemas.js';
import { Button } from '../../components/ui/button.js';
import { TextareaField } from '../../form/TextareaField.js';
import { RecordName } from '../../records/RecordPicker.js';
import { AuditStrip } from '../../ui/AuditStrip.js';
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
import { serverMessage, useNotification } from '../../ui/Toasts.js';
import { UserChipById } from '../user/UserChipById.js';
import { decisionApi } from './decision.api.js';
import { KIND, REVIEW, SCOPE, WIDER } from './review.js';
import { Markdown } from '../../ui/Markdown.js';

// One decision in full, and the place it is reviewed: confirm it, mark it
// wrong, or mark it superseded, with a note. A session reading the log is told
// the review and the note.

export function DecisionView() {
  const navigate = useNavigate();
  const { id } = useParams();
  const recordId = Number(id);
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const [note, setNote] = useState<string | null>(null);
  const query = decisionApi.get.useQuery({
    queryKey: ['decision', recordId],
    queryData: { params: { id: recordId } },
  });
  const update = decisionApi.update.useMutation({
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['decision', recordId] });
      void queryClient.invalidateQueries({ queryKey: ['decisions'] });
      addNotification({ message: 'Review recorded', type: 'success' });
    },
    onError: (error) =>
      addNotification({ message: serverMessage(error, "Couldn't record that"), type: 'error' }),
  });

  if (query.isPending) return <p>Loading…</p>;
  const row = query.data?.body as Decision | undefined;
  if (!row) return <p>Not found.</p>;
  const state = REVIEW[row.review] ?? { label: row.review, tone: 'muted' as const };
  const text = note ?? row.reviewNote ?? '';
  const mark = (review: Decision['review']) =>
    update.mutate({
      params: { id: row.id },
      body: { review, reviewNote: text.trim() || null, reviewedAt: new Date() },
    });
  const long = (value: string | null) =>
    value ? <Markdown text={value} mode="markdown" breaks className="text-sm" /> : <Empty />;

  return (
    <RecordView
      backTo={row.project_id ? `/decisions?project=${row.project_id}&review=any` : '/decisions'}
      backLabel="Decisions"
      title={row.title}
      titleExtras={
        <>
          <IdChip>#{row.id}</IdChip>
          <Pill tone={state.tone}>{state.label}</Pill>
        </>
      }
      subtitle={
        <AuditStrip
          entries={[
            { label: 'Recorded', at: row.createdAt, userId: row.createdBy },
            { label: 'Updated', at: row.updatedAt, userId: row.updatedBy },
          ]}
          renderUser={(userId) => <UserChipById userId={userId} />}
        />
      }
      actions={<Button onClick={() => void navigate(`/decisions/${row.id}/edit`)}>Edit</Button>}
    >
      <Section title="The decision">{long(row.decision)}</Section>
      <Section title="Details">
        <ViewFieldGrid>
          <ViewField label="Kind">{KIND[row.kind] ?? row.kind}</ViewField>
          <ViewField label="Applies to">
            {SCOPE[row.scope]}
            {row.scopeAsked && row.scopeAsked !== row.scope
              ? ` (the session wanted ${SCOPE[row.scopeAsked]})`
              : ''}
            {WIDER[row.scope] ? (
              <Button
                variant="outline"
                size="sm"
                className="ml-2"
                disabled={update.isPending}
                onClick={() =>
                  update.mutate({
                    params: { id: row.id },
                    body: { scope: WIDER[row.scope] ?? row.scope },
                  })
                }
              >
                Widen to {SCOPE[WIDER[row.scope] ?? row.scope]}
              </Button>
            ) : null}
          </ViewField>
          <ViewField label="Made in">
            {row.thread_id ? (
              <Link to={`/console?t=${row.thread_id}`}>Thread {row.thread_id}</Link>
            ) : (
              <Empty />
            )}
          </ViewField>
          <ViewField label="Project">
            {row.project_id ? (
              <RecordName field="project_id" id={row.project_id} />
            ) : (
              'Every project'
            )}
          </ViewField>
          <ViewField label="Recorded by">
            {row.fromSession_id ? (
              <Link to={`/sessions/${row.fromSession_id}`}>A session</Link>
            ) : (
              'A person'
            )}
          </ViewField>
          <ViewField label="Written down at">{row.source ?? <Empty />}</ViewField>
          <ViewField label="What forced it">{long(row.context)}</ViewField>
          <ViewField label="What follows from it">{long(row.consequences)}</ViewField>
        </ViewFieldGrid>
      </Section>
      <Section title="Your review">
        <p className="mb-3 text-sm text-muted-foreground">
          {row.reviewedAt ? `Reviewed ${formatWhen(row.reviewedAt)}.` : 'Not reviewed yet.'}{' '}
          Sessions it applies to are told the review and your note.
        </p>
        <TextareaField
          className="max-w-xl"
          label="Note"
          help="Why it is right or wrong, or what replaced it."
          value={text}
          onChange={setNote}
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <Button disabled={update.isPending} onClick={() => mark('confirmed')}>
            Confirm
          </Button>
          <Button variant="outline" disabled={update.isPending} onClick={() => mark('wrong')}>
            Mark wrong
          </Button>
          <Button variant="outline" disabled={update.isPending} onClick={() => mark('superseded')}>
            Superseded
          </Button>
        </div>
      </Section>
    </RecordView>
  );
}
