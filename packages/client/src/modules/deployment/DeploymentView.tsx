import { useParams, Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { Deployment } from '@app/shared/deployment/deployment.schemas.js';
import { Button } from '../../components/ui/button.js';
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
import { agentSessionApi } from '../agentSession/agentSession.api.js';
import { UserChipById } from '../user/UserChipById.js';
import { deploymentApi } from './deployment.api.js';
import { DEPLOY_STATE } from './state.js';

// One release sent to one target: who asked, how it stands, and what each step
// printed. While it is not over the screen asks again every few seconds.

// PLACEHOLDER, not measured: how often an unfinished deployment is asked about.
const REFRESH_MS = 3_000;
const OPEN = ['held', 'queued', 'running'];

export function DeploymentView() {
  const { id } = useParams();
  const recordId = Number(id);
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const query = deploymentApi.get.useQuery({
    queryKey: ['deployment', recordId],
    queryData: { params: { id: recordId } },
    refetchInterval: (latest) => {
      const state = (latest.state.data?.body as Deployment | undefined)?.state;
      return state === undefined || OPEN.includes(state) ? REFRESH_MS : false;
    },
  });
  const decide = agentSessionApi.decideDeploy.useMutation({
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['deployment', recordId] }),
    onError: (error) =>
      addNotification({ message: serverMessage(error, "Couldn't record that"), type: 'error' }),
  });

  if (query.isPending) return <p>Loading…</p>;
  const row = query.data?.body as Deployment | undefined;
  if (!row) return <p>Not found.</p>;
  const state = DEPLOY_STATE[row.state] ?? { label: row.state, tone: 'muted' as const };
  const when = (value: Date | string | null) => (value ? formatWhen(value) : <Empty />);

  return (
    <RecordView
      backTo="/deployments"
      backLabel="Deployments"
      title={`Deployment of ${row.ref}`}
      titleExtras={
        <>
          <IdChip>#{row.id}</IdChip>
          <Pill tone={state.tone}>{state.label}</Pill>
        </>
      }
      subtitle={
        <AuditStrip
          entries={[{ label: 'Asked', at: row.createdAt, userId: row.createdBy }]}
          renderUser={(userId) => <UserChipById userId={userId} />}
        />
      }
      actions={
        row.state === 'held' ? (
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
              Allow
            </Button>
          </>
        ) : null
      }
    >
      <Section title="Details">
        <ViewFieldGrid>
          <ViewField label="Target">
            <RecordName field="target_id" id={row.target_id} />
          </ViewField>
          <ViewField label="Branch or tag">{row.ref}</ViewField>
          <ViewField label="Release">{row.releaseId ?? <Empty />}</ViewField>
          <ViewField label="Asked by">
            {row.fromSession_id ? (
              <Link to={`/sessions/${row.fromSession_id}`}>A session</Link>
            ) : (
              'You, from the console'
            )}
          </ViewField>
          <ViewField label="Its reason">{row.reason ?? <Empty />}</ViewField>
          <ViewField label="Started">{when(row.startedAt)}</ViewField>
          <ViewField label="Ended">{when(row.finishedAt)}</ViewField>
        </ViewFieldGrid>
      </Section>
      <Section title="What was run">
        {row.log ? (
          <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap rounded-md border bg-muted/30 p-3 font-mono text-[12px] leading-relaxed">
            {row.log}
          </pre>
        ) : (
          <p className="text-sm text-muted-foreground">Nothing has run yet.</p>
        )}
      </Section>
    </RecordView>
  );
}
