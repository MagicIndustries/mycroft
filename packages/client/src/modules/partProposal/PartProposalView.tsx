import { useParams, Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { PartProposal } from '@app/shared/partProposal/partProposal.schemas.js';
import { Button } from '../../components/ui/button.js';
import { AuditStrip } from '../../ui/AuditStrip.js';
import { RecordView, Section, IdChip, Pill, type PillTone } from '../../ui/RecordView.js';
import { serverMessage, useNotification } from '../../ui/Toasts.js';
import { agentSessionApi } from '../agentSession/agentSession.api.js';
import { instructionPartApi } from '../instructionPart/instructionPart.api.js';
import { UserChipById } from '../user/UserChipById.js';
import { partProposalApi } from './partProposal.api.js';

// A change to an instruction part that a session proposed. The operator reads
// the text in force beside the proposed text and says yes or no; nothing
// changes until then. This is the only place a proposal is decided with both
// texts in view (the sessions board can answer it too, from the note alone).

const STATE: Record<string, { label: string; tone: PillTone }> = {
  held: { label: 'Waiting for you', tone: 'warning' },
  accepted: { label: 'Accepted', tone: 'success' },
  declined: { label: 'Declined', tone: 'muted' },
};

const textClass =
  'max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-md border bg-muted/30 p-3 font-mono text-[13px] leading-relaxed';

/** Lines of `text` that the other text does not have, so a changed line stands out. */
function marked(text: string, other: string | null) {
  const others = new Set((other ?? '').split('\n').map((line) => line.trim()));
  return text.split('\n').map((line, index) => ({
    key: index,
    line,
    changed: other !== null && line.trim() !== '' && !others.has(line.trim()),
  }));
}

function Text({ text, other, tone }: { text: string; other: string | null; tone: string }) {
  return (
    <div className={textClass}>
      {marked(text, other).map(({ key, line, changed }) => (
        <div key={key} className={changed ? tone : undefined}>
          {line || ' '}
        </div>
      ))}
    </div>
  );
}

export function PartProposalView() {
  const { id } = useParams();
  const recordId = Number(id);
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const query = partProposalApi.get.useQuery({
    queryKey: ['partProposal', recordId],
    queryData: { params: { id: recordId } },
  });
  const row = query.data?.body as PartProposal | undefined;
  const part = instructionPartApi.get.useQuery({
    queryKey: ['instructionPart', row?.part_id],
    queryData: { params: { id: row?.part_id ?? 0 } },
    enabled: Boolean(row?.part_id),
  });
  const decide = agentSessionApi.decideProposal.useMutation({
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['partProposal', recordId] });
      void queryClient.invalidateQueries({ queryKey: ['partProposals'] });
      void queryClient.invalidateQueries({ queryKey: ['instructionPart'] });
      addNotification({
        message: result.body.status === 'accepted' ? 'Accepted and written' : 'Declined',
        type: 'success',
      });
    },
    onError: (error) =>
      addNotification({ message: serverMessage(error, "Couldn't record that"), type: 'error' }),
  });

  if (query.isPending) return <p>Loading…</p>;
  if (!row) return <p>Not found.</p>;
  const current = part.data?.status === 200 ? (part.data.body as { body: string }).body : null;
  const state = STATE[row.state] ?? { label: row.state, tone: 'muted' as PillTone };
  const held = row.state === 'held';

  return (
    <RecordView
      backTo="/partProposals"
      backLabel="Proposed changes"
      title={row.name}
      titleExtras={
        <>
          <IdChip>#{row.id}</IdChip>
          <Pill tone={state.tone}>{state.label}</Pill>
        </>
      }
      subtitle={
        <AuditStrip
          entries={[{ label: 'Proposed', at: row.createdAt, userId: row.createdBy }]}
          renderUser={(userId) => <UserChipById userId={userId} />}
        />
      }
      actions={
        held ? (
          <>
            <Button
              variant="outline"
              disabled={decide.isPending}
              onClick={() => decide.mutate({ params: { id: row.id }, body: { decision: 'deny' } })}
            >
              Decline
            </Button>
            <Button
              disabled={decide.isPending}
              onClick={() => decide.mutate({ params: { id: row.id }, body: { decision: 'allow' } })}
            >
              Accept
            </Button>
          </>
        ) : null
      }
    >
      <Section title="Why">
        <p className="text-sm">{row.note}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          {row.part_id ? (
            <>
              A change to the {row.kind}{' '}
              <Link className="underline" to={`/instructionParts/${row.part_id}`}>
                {row.name}
              </Link>
              .
            </>
          ) : (
            <>A new {row.kind}. If accepted it belongs to the project whose session wrote it.</>
          )}{' '}
          {row.fromSession_id ? (
            <Link className="underline" to={`/sessions/${row.fromSession_id}`}>
              The session that proposed it
            </Link>
          ) : null}
        </p>
        {row.answer ? <p className="mt-2 text-sm">Your answer: {row.answer}</p> : null}
      </Section>
      <div className={row.part_id ? 'grid gap-6 lg:grid-cols-2' : undefined}>
        {row.part_id ? (
          <Section title={held ? 'Text in force' : 'Text in force now'}>
            {current === null ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : (
              <Text text={current} other={row.body} tone="bg-destructive/10" />
            )}
          </Section>
        ) : null}
        <Section title="Proposed text">
          <Text text={row.body} other={row.part_id ? current : null} tone="bg-success/15" />
        </Section>
      </div>
    </RecordView>
  );
}
