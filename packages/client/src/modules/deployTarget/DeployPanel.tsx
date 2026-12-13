import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { DeployPlan } from '@app/shared/agentSession/agentSession.schemas.js';
import { Button } from '../../components/ui/button.js';
import { TextField } from '../../form/TextField.js';
import { Section } from '../../ui/RecordView.js';
import { serverMessage, useNotification } from '../../ui/Toasts.js';
import { agentSessionApi } from '../agentSession/agentSession.api.js';

// Deploy from a target's own screen: name a branch or tag, read what would be
// run, then run it. Showing the plan runs nothing.

export function DeployPanel({ targetId }: { targetId: number }) {
  const navigate = useNavigate();
  const { addNotification } = useNotification();
  const [ref, setRef] = useState('');
  const [plan, setPlan] = useState<DeployPlan | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const body = { target_id: targetId, ref: ref.trim() };

  const planIt = agentSessionApi.planDeploy.useMutation({
    onSuccess: (result) => {
      setProblem(null);
      setPlan(result.body as DeployPlan);
    },
    onError: (error) => {
      setPlan(null);
      setProblem(serverMessage(error, "Couldn't work out the plan"));
    },
  });
  const deploy = agentSessionApi.askDeploy.useMutation({
    onSuccess: (result) => void navigate(`/deployments/${result.body.id}`),
    onError: (error) =>
      addNotification({ message: serverMessage(error, "Couldn't start it"), type: 'error' }),
  });
  const ready = body.ref !== '';

  return (
    <Section title="Deploy">
      <div className="flex max-w-xl flex-wrap items-end gap-3">
        <TextField
          className="min-w-64 flex-1"
          label="Branch or tag"
          help="It must be pushed: the code is fetched fresh from the project’s remote."
          value={ref}
          onChange={(value) => {
            setRef(value);
            setPlan(null);
          }}
        />
        <Button
          variant="outline"
          disabled={!ready || planIt.isPending}
          onClick={() => planIt.mutate({ body })}
        >
          Show the plan
        </Button>
        <Button disabled={!ready || deploy.isPending} onClick={() => deploy.mutate({ body })}>
          Deploy
        </Button>
      </div>
      {problem ? <p className="mt-3 text-sm text-destructive">{problem}</p> : null}
      {plan ? (
        <ol className="mt-4 space-y-3">
          {plan.steps.map((step, index) => (
            <li key={step.title} className="rounded-md border p-3">
              <p className="text-sm font-medium">
                {index + 1}. {step.title}
                {step.always ? (
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    runs even if an earlier step fails
                  </span>
                ) : null}
              </p>
              <pre className="mt-2 overflow-auto whitespace-pre-wrap text-[12px] text-muted-foreground">
                {step.command}
              </pre>
              {step.secrets.length > 0 ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Given the secret{step.secrets.length > 1 ? 's' : ''}: {step.secrets.join(', ')}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}
    </Section>
  );
}
