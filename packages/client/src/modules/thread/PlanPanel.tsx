import type { ThreadPlanView } from '@app/shared/thread/threadPlan.js';
import { cn } from '../../lib/utils.js';
import { threadApi } from './thread.api.js';

// A thread's plan of steps (threads/plans.service.ts), in the side panel: each
// step with where it stands, what it waits for, and the thread doing it.

type StepState = ThreadPlanView['steps'][number]['state'];

const MARK: Record<StepState, { shape: string; word: string; tone: string }> = {
  waiting: { shape: '○', word: 'waiting', tone: 'text-muted-foreground' },
  started: { shape: '◐', word: 'working', tone: 'text-primary' },
  done: { shape: '●', word: 'done', tone: 'text-success' },
  failed: { shape: '✕', word: 'failed', tone: 'text-destructive' },
  cancelled: { shape: '–', word: 'cancelled', tone: 'text-muted-foreground' },
  held: { shape: '⏸', word: 'needs you', tone: 'text-warning' },
  set_aside: { shape: '⊘', word: 'set aside', tone: 'text-muted-foreground' },
};

const STATUS: Record<ThreadPlanView['status'], string> = {
  running: 'Running',
  checking: 'Every step finished; being checked',
  done: 'Done',
  stopped: 'Stopped',
};

export function PlanPanel({
  threadId,
  queryKey,
  onPick,
}: {
  threadId: number;
  queryKey: readonly unknown[];
  onPick: (id: number) => void;
}) {
  const answer = threadApi.plan.useQuery({
    queryKey: [...queryKey, 'plan', threadId],
    queryData: { query: { thread_id: threadId } },
  });
  const plan = answer.data?.status === 200 ? answer.data.body.plan : null;
  if (!plan) return null;
  const done = plan.steps.filter((s) => s.state === 'done').length;
  const titleOf = new Map(plan.steps.map((s) => [s.key, s.title]));
  return (
    <div className="border-t pt-2">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
        Plan · {done} of {plan.steps.length} done
      </p>
      <p className="text-muted-foreground">{STATUS[plan.status]}</p>
      {plan.reason ? <p className="line-clamp-3 text-muted-foreground">{plan.reason}</p> : null}
      <ol className="mt-1 space-y-1">
        {plan.steps.map((step) => {
          const mark = MARK[step.state];
          return (
            <li key={step.key} className="flex gap-1.5">
              <span aria-hidden="true" className={cn('shrink-0', mark.tone)}>
                {mark.shape}
              </span>
              <span className="min-w-0">
                {step.threadId !== null ? (
                  <button
                    type="button"
                    className="text-left underline"
                    onClick={() => step.threadId !== null && onPick(step.threadId)}
                  >
                    {step.title}
                  </button>
                ) : (
                  <span>{step.title}</span>
                )}{' '}
                <span className={mark.tone}>{mark.word}</span>
                {step.dependsOn.length > 0 ? (
                  <span className="block text-muted-foreground">
                    after {step.dependsOn.map((k) => titleOf.get(k) ?? k).join(', ')}
                  </span>
                ) : null}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
