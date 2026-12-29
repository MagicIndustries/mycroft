import type { ThreadPlanView } from '@app/shared/thread/threadPlan.js';
import { useState } from 'react';
import { cn } from '../../lib/utils.js';
import { briefAmendmentApi } from '../briefAmendment/briefAmendment.api.js';
import { planStepApi } from '../planStep/planStep.api.js';
import { threadBriefApi } from '../threadBrief/threadBrief.api.js';
import {
  type AmendmentLike,
  amendmentsOf,
  type BriefLike,
  briefOf,
  STEP_MARK,
  type StepLike,
  stepDetail,
} from './coreRecord.js';
import { threadApi } from './thread.api.js';

// The brief of a thread Mycroft's core speaks for: what the thread is about,
// its plan as a checklist when it has one, and what Mycroft understands the
// operator to want, with each later change on its own line.
//
// The generated list routes have no filter by thread, brief or plan, so each
// reads its newest page (200, the most a route gives) and the rows wanted are
// picked out in the browser. Every key sits under the console's own, so the
// console's live refresh refetches them.
const NEWEST = { page: 1, pageSize: 200, sortBy: 'id', sortDir: 'desc' } as const;

const HEADING = 'text-[11px] uppercase tracking-wide text-muted-foreground';

export function BriefPanel({
  threadId,
  queryKey,
}: {
  threadId: number;
  queryKey: readonly unknown[];
}) {
  const briefs = threadBriefApi.list.useQuery({
    queryKey: [...queryKey, 'core', 'briefs'],
    queryData: { query: NEWEST },
  });
  const amendments = briefAmendmentApi.list.useQuery({
    queryKey: [...queryKey, 'core', 'amendments'],
    queryData: { query: NEWEST },
  });
  // The same request, under the same key, as the plan in the Stats tab.
  const planAnswer = threadApi.plan.useQuery({
    queryKey: [...queryKey, 'plan', threadId],
    queryData: { query: { thread_id: threadId } },
  });
  // Nothing is drawn until the first answer, and a refresh keeps what is
  // shown until the new answer is in.
  if (!briefs.data) {
    return briefs.isError ? (
      <p className="mb-4 text-muted-foreground">The brief could not be read.</p>
    ) : null;
  }
  if (briefs.data.status !== 200) {
    return <p className="mb-4 text-muted-foreground">The brief could not be read.</p>;
  }
  const brief = briefOf(briefs.data.body.items as BriefLike[], threadId);
  const plan = planAnswer.data?.status === 200 ? planAnswer.data.body.plan : null;
  const changes =
    brief && amendments.data?.status === 200
      ? amendmentsOf(amendments.data.body.items as AmendmentLike[], brief.id)
      : [];
  if (!brief && !plan) return <p className="mb-4 text-muted-foreground">No brief yet.</p>;
  return (
    <div className="mb-4 space-y-3">
      {brief ? (
        <p className="whitespace-pre-wrap">{brief.summary}</p>
      ) : (
        <p className="text-muted-foreground">No brief yet.</p>
      )}
      {plan ? <PlanChecklist key={plan.id} plan={plan} queryKey={queryKey} /> : null}
      {brief ? (
        <div className={cn(plan && 'border-t pt-2')}>
          <p className={HEADING}>What I understand you want</p>
          <p className="whitespace-pre-wrap">{brief.wants}</p>
          {changes.length > 0 ? (
            <ul className="mt-1.5 space-y-1.5">
              {changes.map((change) => (
                <li key={change.id} className="border-l-2 border-primary pl-2">
                  <span className="block text-[11px] uppercase tracking-wide text-primary">
                    Change
                  </span>
                  <span className="whitespace-pre-wrap">{change.text}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** The plan as a checklist; a step opens in place to show what it was asked to do. */
function PlanChecklist({ plan, queryKey }: { plan: ThreadPlanView; queryKey: readonly unknown[] }) {
  // The steps the operator opened. Only a click changes it, so a refresh
  // leaves open what was open.
  const [open, setOpen] = useState<readonly string[]>([]);
  // A step's detail is on the step record, not in the plan the console is
  // sent; it is read once a step is first opened.
  const steps = planStepApi.list.useQuery({
    queryKey: [...queryKey, 'core', 'planSteps'],
    queryData: { query: NEWEST },
    enabled: open.length > 0,
  });
  const records = steps.data?.status === 200 ? (steps.data.body.items as StepLike[]) : null;
  const done = plan.steps.filter((step) => step.state === 'done').length;
  return (
    <div className="border-t pt-2">
      <p className={HEADING}>
        Plan · {done} of {plan.steps.length} done
      </p>
      <ol className="mt-1 space-y-1">
        {plan.steps.map((step) => {
          const mark = STEP_MARK[step.state];
          const shown = open.includes(step.key);
          const detail = records ? stepDetail(records, plan.id, step.key) : null;
          return (
            <li key={step.key} className="flex gap-1.5">
              <span aria-hidden="true" className={cn('shrink-0', mark.tone)}>
                {mark.shape}
              </span>
              <span className="min-w-0">
                <button
                  type="button"
                  aria-expanded={shown}
                  className="text-left underline"
                  onClick={() =>
                    setOpen((was) =>
                      was.includes(step.key)
                        ? was.filter((key) => key !== step.key)
                        : [...was, step.key],
                    )
                  }
                >
                  {step.title}
                </button>{' '}
                <span className={mark.tone}>{mark.word}</span>
                {shown ? (
                  <span className="mt-0.5 block border-l-2 pl-2 text-muted-foreground">
                    {detail ? (
                      <>
                        <span className="block whitespace-pre-wrap">{detail.ask}</span>
                        {detail.result ? (
                          <span className="mt-1 block whitespace-pre-wrap text-foreground">
                            {detail.result}
                          </span>
                        ) : null}
                      </>
                    ) : records || steps.isError ? (
                      'No more detail for this step.'
                    ) : (
                      '…'
                    )}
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
