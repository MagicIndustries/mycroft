import { createSystemActor, type Actor } from '@hodor/core';
import type {
  BridgeAccessAnswer,
  BridgePlanAmend,
  BridgePlanPropose,
  BridgePlanStep,
} from '@app/shared/bridge/bridge.schemas.js';
import type { AgentPurpose } from '@app/shared/agentSession/agentSession.constants.js';
import type { Plan as PlanRow } from '@app/shared/plan/plan.schemas.js';
import type { PlanStep as PlanStepRow } from '@app/shared/planStep/planStep.schemas.js';
import type { Thread as ThreadRow } from '@app/shared/thread/thread.schemas.js';
import type { ThreadPlanView } from '@app/shared/thread/threadPlan.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { limitsService } from '../limits/limits.service.js';
import { modelOptionService } from '../modelOption/modelOption.service.js';
import { noteOwn } from '../orchestrator/own.js';
import { planService } from '../plan/plan.service.js';
import { planStepService } from '../planStep/planStep.service.js';
import { threadService } from '../thread/thread.service.js';
import { threadWorktreeService } from '../threadWorktree/threadWorktree.service.js';
import { workLimitService } from '../workLimit/workLimit.service.js';
import {
  allFinished,
  blockedByFailure,
  type DraftStep,
  planProblem,
  planText,
  readySteps,
  type Step,
  stepPrompt,
} from './plan.js';
import type { StepDraft } from './intake.js';
import { tellThread } from './tell.js';
import { endSessions, stoppedSince, treeOf } from './halt.js';
import { closeThreadBy, onBrief, onThreadClosed, splitOff } from './threads.service.js';

// Runs plans (rules in plan.ts): starts each step as a thread of its own when
// the steps it depends on are done, hands it their results, and wakes the
// coordinating session only when a step fails or the whole plan is finished.

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

const asStep = (row: PlanStepRow): Step & { threadId: number | null } => ({
  key: row.key,
  title: row.title,
  state: row.state,
  dependsOn: row.dependsOn,
  result: row.result,
  threadId: row.thread_id,
});

const toDraft = (s: BridgePlanStep): DraftStep => ({
  key: s.key,
  title: s.title,
  ask: s.ask,
  dependsOn: s.depends_on ?? [],
});

/** Every named model must be one Mycroft has enabled. */
async function modelProblem(steps: BridgePlanStep[]): Promise<string | null> {
  for (const s of steps) {
    if (s.model && !(await modelOptionService.findByName(s.model))?.enabled)
      return `Mycroft has no model called "${s.model}" enabled (step "${s.key}"). Leave the model out, or name one of: ${(await modelOptionService.findEnabled()).map((m) => m.name).join(', ')}.`;
  }
  return null;
}

async function addSteps(
  plan: PlanRow,
  steps: BridgePlanStep[],
  from: number,
  actor: Actor,
): Promise<void> {
  let position = from;
  for (const s of steps) {
    await planStepService.create(
      {
        plan_id: plan.id,
        key: s.key,
        title: s.title,
        ask: s.ask,
        purpose: s.purpose ?? null,
        model: s.model ?? null,
        dependsOn: s.depends_on ?? [],
        repos: null,
        skills: null,
        state: 'waiting',
        thread_id: null,
        result: null,
        position: position++,
        startedAt: null,
        finishedAt: null,
      },
      actor,
    );
  }
}

// One pass at a time per plan; a pass asked for meanwhile runs after it.
const advancing = new Map<number, boolean>();

/**
 * Start every step whose dependencies are done, as long as the limits allow.
 * Returns why steps that could start are held, when they are.
 */
async function advance(planId: number, actor: Actor): Promise<string | null> {
  if (advancing.has(planId)) {
    advancing.set(planId, true);
    return null;
  }
  advancing.set(planId, false);
  let held: string | null = null;
  try {
    do {
      advancing.set(planId, false);
      held = await advanceOnce(planId, actor);
    } while (advancing.get(planId));
  } finally {
    advancing.delete(planId);
  }
  return held;
}

async function advanceOnce(planId: number, actor: Actor): Promise<string | null> {
  const plan = await planService.findById(planId);
  if (plan?.status !== 'running') return null;
  const parent = await threadService.findById(plan.thread_id);
  if (!parent || parent.closedAt) return null;
  // A thread Mycroft's core speaks for: its plan's steps are pieces of the
  // thread's own work, run by the core (core/plan.service.ts), never threads.
  if (parent.core) return null;
  // The operator stopped it, or a thread above it: nothing more starts.
  if (await stoppedSince(parent)) return null;
  const rows = await planStepService.findForPlan(plan.id);
  const byKey = new Map(rows.map((r) => [r.key, r]));
  // Steps started whose session has not registered yet still take a place:
  // forSplit counts their threads. The checks and starts run with no other
  // split of this thread tree between them.
  const held = await limitsService.oneSplitAtATime(parent, async () => {
    for (const ready of readySteps(rows.map((r) => ({ ...asStep(r), row: r })))) {
      // The same limits as any split: split depth and sessions per thread. A
      // step held by them stays waiting and is tried again when a session stops
      // or ends, or a limit changes.
      const held = await limitsService.forSplit(parent);
      if (held) return held;
      const step = ready.row;
      const deps = await Promise.all(
        step.dependsOn
          .map((k) => byKey.get(k))
          .filter((d): d is PlanStepRow => !!d && d.state === 'done')
          .map(async (d) => ({
            title: d.title,
            result: d.result,
            // Where its work is, for a step that brings pieces together.
            branch:
              d.thread_id === null
                ? null
                : ((await threadWorktreeService.findForThread(d.thread_id))[0]?.branch ?? null),
          })),
      );
      // Marked first, so a second pass cannot start it again.
      await planStepService.update(step.id, { state: 'started', startedAt: new Date() }, actor);
      const child = await splitOff(
        parent,
        {
          relation: 'blocking',
          by: 'session',
          why: `Step "${step.title}" of this thread's plan.${plan.note ? ` ${plan.note}` : ''}`,
          title: step.title,
          prompt: stepPrompt(step.ask, deps),
          carried: [],
          model: step.model,
          session_id: plan.draftedBy_id,
          purpose: (step.purpose as AgentPurpose | null) ?? null,
          resultWakes: false,
        },
        actor,
      );
      await planStepService.update(step.id, { thread_id: child.id }, actor);
      void tellThread(
        parent.id,
        `Mycroft: started step "${step.title}" of the plan as the thread "${child.title}"${deps.length > 0 ? `, with the results of ${deps.map((d) => `"${d.title}"`).join(', ')}` : ''}.`,
        actor,
        { kind: 'progress' },
      ).catch(() => undefined);
    }
    return null;
  });
  if (held) return held;
  const steps = (await planStepService.findForPlan(plan.id)).map(asStep);
  if (allFinished(steps)) await startCheck(plan, parent, steps, actor);
  return null;
}

/** Every step is finished: wake the coordinating session once to check the parts fit. */
async function startCheck(plan: PlanRow, parent: ThreadRow, steps: Step[], actor: Actor) {
  await planService.update(plan.id, { status: 'checking' }, actor);
  const told = await tellThread(
    parent.id,
    [
      `Mycroft: every step of this thread's plan is finished (${steps.filter((s) => s.state === 'done').length} done${steps.some((s) => s.state === 'cancelled') ? `, ${steps.filter((s) => s.state === 'cancelled').length} cancelled` : ''}). Their reports came to you as they finished.`,
      planText(steps),
      'Check that the parts fit together: contracts, names, the order things land in. If something is missing or does not fit, add or re-run steps with amend_plan. When it is all right, report to the operator with report_result.',
    ].join('\n'),
    actor,
    { kind: 'result', asked: true },
  ).catch(() => false);
  // Nobody to check it: there is no session for the thread any more.
  if (!told) await finish(plan, 'done', 'Finished; no session was left to check the parts.', actor);
  await threadService.announce(parent.id);
}

async function finish(plan: PlanRow, status: 'done' | 'stopped', why: string, actor: Actor) {
  await planService.update(plan.id, { status, finishedAt: new Date() }, actor);
  void noteOwn({
    kind: 'plan',
    thread_id: plan.thread_id,
    summary: `Plan ${plan.id} ${status}: ${why}`,
  });
  await threadService.announce(plan.thread_id);
}

async function sessionThread(from: string) {
  const session = await agentSessionService.resolveLive(from);
  if (!session) return null;
  const thread =
    session.thread_id === null ? null : await threadService.findById(session.thread_id);
  return { session, thread };
}

const answer = (ok: boolean, text: string): BridgeAccessAnswer => ({ ok, text });

export const plansService = {
  /** A session laying out its thread's work as steps. Null for an unknown session. */
  async propose(input: BridgePlanPropose): Promise<BridgeAccessAnswer | null> {
    const found = await sessionThread(input.from);
    if (!found) return null;
    const { session, thread } = found;
    if (!thread)
      return answer(false, 'This session does not belong to a thread, so it has no plan.');
    if (thread.owner !== 'operator')
      return answer(
        false,
        "Plans run only in threads that are the operator's line of work. Use propose_split for each part instead.",
      );
    const open = await planService.findOpenForThread(thread.id);
    if (open) {
      const steps = (await planStepService.findForPlan(open.id)).map(asStep);
      return answer(
        false,
        `This thread already has a plan in hand. Change it with amend_plan instead:\n${planText(steps)}`,
      );
    }
    const problem = planProblem(input.steps.map(toDraft)) ?? (await modelProblem(input.steps));
    if (problem) return answer(false, `The plan was not started: ${problem}`);
    const actor = await systemActor();
    const plan = await planService.create(
      {
        thread_id: thread.id,
        draftedBy_id: session.id,
        status: 'running',
        note: input.reason,
        finishedAt: null,
        combined: input.combined === true,
      },
      actor,
    );
    await addSteps(plan, input.steps, 0, actor);
    void noteOwn({
      kind: 'plan',
      thread_id: thread.id,
      session_id: session.id,
      summary: `Plan ${plan.id} drafted for "${thread.title}": ${input.steps.length} steps`,
    });
    const held = await advance(plan.id, actor);
    await threadService.announce(thread.id);
    const steps = (await planStepService.findForPlan(plan.id)).map(asStep);
    return answer(
      true,
      [
        `Mycroft runs the plan: each step starts in a thread of its own once the steps it depends on are done, and is given their results. Do not do the steps' work here, and do not pass results between them.`,
        held
          ? `Steps that could start are held for now: ${held} They start when there is room.`
          : '',
        `Each step's report reaches you with your next turn. You are woken when a step fails, and once when every step is finished, to check the parts fit together. The operator's messages in this thread still come to you: change the plan with amend_plan.`,
        planText(steps),
      ]
        .filter(Boolean)
        .join('\n'),
    );
  },

  /** A session changing its thread's plan. Null for an unknown session. */
  async amend(input: BridgePlanAmend): Promise<BridgeAccessAnswer | null> {
    const found = await sessionThread(input.from);
    if (!found) return null;
    const { thread } = found;
    if (!thread)
      return answer(false, 'This session does not belong to a thread, so it has no plan.');
    const plan =
      (await planService.findOpenForThread(thread.id)) ??
      (await planService.findLatestForThreads([thread.id])).find((p) => p.status === 'done');
    if (!plan) return answer(false, 'This thread has no plan. Lay one out with propose_plan.');
    const actor = await systemActor();
    const rows = await planStepService.findForPlan(plan.id);
    const byKey = new Map(rows.map((r) => [r.key, r]));
    const unknown = [...(input.cancel ?? []), ...(input.retry ?? []).map((r) => r.key)].filter(
      (k) => !byKey.has(k),
    );
    if (unknown.length > 0)
      return answer(
        false,
        `Nothing was changed: no step has the key ${unknown.map((k) => `"${k}"`).join(', ')}.\n${planText(rows.map(asStep))}`,
      );
    const adding = input.add ?? [];
    if (adding.length > 0) {
      const problem =
        planProblem(adding.map(toDraft), rows.map(asStep)) ?? (await modelProblem(adding));
      if (problem) return answer(false, `Nothing was changed: ${problem}`);
    }
    const said: string[] = [];
    // Every step is marked cancelled before any of their threads is closed:
    // closing one frees room, and the plan would start a step still waiting to
    // be cancelled (thread 233, 2026-12-28: two pieces began mid-cancel).
    const closing: number[] = [];
    for (const key of input.cancel ?? []) {
      const step = byKey.get(key);
      if (!step) continue;
      if (step.state === 'done' || step.state === 'cancelled') {
        said.push(`"${key}" is already ${step.state}; left as it is.`);
        continue;
      }
      await planStepService.update(step.id, { state: 'cancelled', finishedAt: new Date() }, actor);
      if (step.state === 'started' && step.thread_id !== null) closing.push(step.thread_id);
      said.push(`Cancelled "${key}".`);
    }
    for (const id of closing) {
      const child = await threadService.findById(id);
      if (!child) continue;
      await closeThreadBy(child, actor, 'the plan: its coordinating session cancelled the step');
      // Cancelled means stopped: its sessions end now, and those under it.
      const tree = await treeOf(child);
      await endSessions(
        tree.map((t) => t.id),
        actor,
        true,
      );
    }
    for (const r of input.retry ?? []) {
      const step = byKey.get(r.key);
      if (!step) continue;
      if (step.state !== 'failed' && step.state !== 'cancelled') {
        said.push(`"${r.key}" is ${step.state}, so it is not run again.`);
        continue;
      }
      await planStepService.update(
        step.id,
        {
          state: 'waiting',
          ask: r.ask ?? step.ask,
          thread_id: null,
          result: null,
          startedAt: null,
          finishedAt: null,
        },
        actor,
      );
      said.push(`"${r.key}" will run again${r.ask ? ' with the new ask' : ''}.`);
    }
    if (adding.length > 0) {
      await addSteps(plan, adding, rows.length, actor);
      said.push(`Added ${adding.map((s) => `"${s.key}"`).join(', ')}.`);
    }
    if (plan.status !== 'running')
      await planService.update(plan.id, { status: 'running', finishedAt: null }, actor);
    const held = await advance(plan.id, actor);
    await threadService.announce(thread.id);
    const steps = (await planStepService.findForPlan(plan.id)).map(asStep);
    return answer(
      true,
      [...said, held ? `Steps that could start are held for now: ${held}` : '', planText(steps)]
        .filter(Boolean)
        .join('\n'),
    );
  },

  /**
   * A plan Mycroft drafted itself from a list the operator gave (intake), for
   * a thread with no session: it starts the steps that can go ahead at once.
   * Returns the plan, and why steps that could start are held, when they are.
   */
  async fromIntake(
    thread: ThreadRow,
    note: string,
    steps: StepDraft[],
    actor: Actor,
    /** A model the operator named in the line, for every piece. */
    model: string | null = null,
  ): Promise<{ plan: PlanRow; held: string | null }> {
    const plan = await planService.create(
      // An intake's pieces are put together by its bring-together step, which
      // depends on them, so the gate already gives them no pull requests.
      {
        thread_id: thread.id,
        draftedBy_id: null,
        // Laid out after the operator stopped the thread: held from the start.
        status: (await stoppedSince(thread)) ? 'stopped' : 'running',
        note,
        finishedAt: null,
        combined: false,
      },
      actor,
    );
    for (const [position, s] of steps.entries())
      await planStepService.create(
        {
          plan_id: plan.id,
          key: s.key,
          title: s.title,
          ask: s.ask,
          purpose: s.purpose,
          model,
          dependsOn: s.dependsOn,
          repos: null,
          skills: null,
          state: s.state,
          thread_id: null,
          result: s.why,
          position,
          startedAt: null,
          finishedAt: null,
        },
        actor,
      );
    void noteOwn({
      kind: 'plan',
      thread_id: thread.id,
      summary: `Plan ${plan.id} laid out by Mycroft from the list in "${thread.title}": ${steps.length} steps (${steps.filter((s) => s.state === 'held').length} held for the operator, ${steps.filter((s) => s.state === 'set_aside').length} set aside)`,
      detail: {
        plan_id: plan.id,
        steps: steps.map((s) => ({ key: s.key, areas: s.areas, ordered: s.ordered })),
      },
    });
    const held = await advance(plan.id, actor);
    await threadService.announce(thread.id);
    return { plan, held };
  },

  /** The operator answered for a held or set-aside piece: it goes ahead, with their answer. */
  async release(planId: number, key: string, answer: string, actor: Actor): Promise<string> {
    const plan = await planService.findById(planId);
    const step = plan
      ? (await planStepService.findForPlan(plan.id)).find((s) => s.key === key)
      : undefined;
    if (!plan || !step) return 'That piece of the plan is no longer there.';
    if (step.state !== 'held' && step.state !== 'set_aside')
      return `"${step.title}" is already ${step.state}.`;
    await planStepService.update(
      step.id,
      {
        state: 'waiting',
        result: null,
        ask: answer.trim()
          ? `${step.ask}\n\nThe operator's answer when asked: ${answer.trim()}`
          : step.ask,
      },
      actor,
    );
    if (plan.status !== 'running')
      await planService.update(plan.id, { status: 'running', finishedAt: null }, actor);
    const held = await advance(plan.id, actor);
    await threadService.announce(plan.thread_id);
    return `Mycroft let "${step.title}" go ahead${held ? `; it starts when there is room (${held})` : ''}.`;
  },

  /** The operator left a held or set-aside piece out of the list. */
  async cancelStep(planId: number, key: string, actor: Actor): Promise<string> {
    const plan = await planService.findById(planId);
    const step = plan
      ? (await planStepService.findForPlan(plan.id)).find((s) => s.key === key)
      : undefined;
    if (!plan || !step) return 'That piece of the plan is no longer there.';
    if (step.state !== 'held' && step.state !== 'set_aside' && step.state !== 'waiting')
      return `"${step.title}" is already ${step.state}.`;
    await planStepService.update(step.id, { state: 'cancelled', finishedAt: new Date() }, actor);
    await advance(plan.id, actor);
    await threadService.announce(plan.thread_id);
    return `Mycroft left "${step.title}" out.`;
  },

  /** A thread's newest plan, for the console. */
  async forThread(threadId: number): Promise<ThreadPlanView | null> {
    const [plan] = await planService.findLatestForThreads([threadId]);
    if (!plan) return null;
    const rows = await planStepService.findForPlan(plan.id);
    const threads = new Map<number, string>();
    for (const r of rows) {
      if (r.thread_id === null) continue;
      const t = await threadService.findById(r.thread_id);
      if (t) threads.set(t.id, t.title);
    }
    return {
      id: plan.id,
      status: plan.status,
      reason: plan.note,
      steps: rows.map((r) => ({
        key: r.key,
        title: r.title,
        state: r.state,
        dependsOn: r.dependsOn,
        purpose: r.purpose,
        threadId: r.thread_id,
        threadTitle: r.thread_id === null ? null : (threads.get(r.thread_id) ?? null),
        detail: r.ask || null,
        result: r.result,
      })),
    };
  },

  /** Try every running plan again: a session stopped, or a limit changed. */
  async advanceAll(): Promise<void> {
    const actor = await systemActor();
    for (const plan of await planService.findRunning()) await advance(plan.id, actor);
  },
};

// A step's thread closed: record how it ended, start what was waiting on it.
// The thread that holds the plan is closed: the plan stops.
onThreadClosed(
  async (closed, result, actor) => {
    const open = await planService.findOpenForThread(closed.id);
    if (open) {
      for (const s of await planStepService.findForPlan(open.id))
        if (s.state === 'waiting')
          await planStepService.update(s.id, { state: 'cancelled', finishedAt: new Date() }, actor);
      await finish(open, 'stopped', 'the thread that holds it was closed', actor);
    }
    const step = await planStepService.findByThread(closed.id);
    if (!step) return;
    const plan = await planService.findById(step.plan_id);
    if (!plan) return;
    if (step.state === 'started') {
      const failed = result === null;
      await planStepService.update(
        step.id,
        { state: failed ? 'failed' : 'done', result, finishedAt: new Date() },
        actor,
      );
      if (failed) {
        const steps = (await planStepService.findForPlan(plan.id)).map(asStep);
        const stuck = blockedByFailure(steps);
        await tellThread(
          plan.thread_id,
          [
            `Mycroft: step "${step.title}" of this thread's plan ended without a report, so it is marked failed.${stuck.length > 0 ? ` ${stuck.map((s) => `"${s.key}"`).join(', ')} wait behind it.` : ''}`,
            'Decide what to do with amend_plan: retry it (with a new ask if it needs one), cancel it, or add other steps. Ask the operator with ask_operator if it is theirs to decide.',
            planText(steps),
          ].join('\n'),
          actor,
          { kind: 'result', asked: true },
        ).catch(() => undefined);
      }
    }
    await advance(plan.id, actor);
    await threadService.announce(plan.thread_id);
  },
  async (closed) => (await planStepService.findByThread(closed.id)) !== undefined,
);

// The coordinating session finished the turn it was woken for, to check the
// finished plan: the plan is done. (A step added with amend_plan during that
// turn sets it running again instead.) Not when it is put to sleep: a thread
// the operator started keeps its session, so that may never happen.
agentSessionService.onStoppedWorking((threadId) => {
  if (threadId === null) return;
  void (async () => {
    const plan = await planService.findOpenForThread(threadId);
    if (plan?.status !== 'checking') return;
    await finish(
      plan,
      'done',
      'its coordinating session checked the finished steps',
      await systemActor(),
    );
  })().catch(() => undefined);
});

// Steps held by the limits are tried again when there may be room. A session
// that stops working still counts under its thread until it ends, so both.
// A new session of a thread with a plan in hand is told of it, whoever drew
// it up: one Mycroft laid out from the operator's list has no session behind it.
onBrief(async (thread) => {
  const [plan] = await planService.findLatestForThreads([thread.id]);
  if (!plan || plan.status === 'done') return null;
  const steps = (await planStepService.findForPlan(plan.id)).map(asStep);
  const held = plan.status === 'stopped';
  return [
    `Mycroft ${held ? 'has a plan for this thread, held because the operator stopped it' : 'is running a plan for this thread'}${plan.draftedBy_id === null ? ", laid out from the operator's list" : ''}. Each step runs in a thread of its own; do not do their work here. Change it with amend_plan (cancel, retry or add steps${held ? '; any change sets it running again, so only do that when the operator says to carry on' : ''}).`,
    planText(steps),
  ].join('\n');
});

agentSessionService.onStoppedWorking(() => void plansService.advanceAll().catch(() => undefined));
agentSessionService.onEnded(() => void plansService.advanceAll().catch(() => undefined));
workLimitService.onChanged(() => void plansService.advanceAll().catch(() => undefined));
