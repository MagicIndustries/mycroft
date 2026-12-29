import { createSystemActor, type Actor } from '@hodor/core';
import type { PlanStep as PlanStepRow } from '@app/shared/planStep/planStep.schemas.js';
import type { Thread as ThreadRow } from '@app/shared/thread/thread.schemas.js';
import type { WorkItem as WorkItemRow } from '@app/shared/workItem/workItem.schemas.js';
import { authService } from '../auth/auth.service.js';
import { planService } from '../plan/plan.service.js';
import { planStepService } from '../planStep/planStep.service.js';
import { resultPacketService } from '../resultPacket/resultPacket.service.js';
import { threadService } from '../thread/thread.service.js';
import { allFinished, planProblem, readySteps, type Step, stepPrompt } from '../threads/plan.js';
import { workItemService } from '../workItem/workItem.service.js';
import {
  keyNamed,
  type PlanLine,
  pieceOf,
  type StepDraft,
  stepKey,
  stepNumber,
  stepStateOf,
} from './plan.js';
import { keptText, workService } from './work.service.js';

// Plans run by Mycroft's core (rules in plan.ts and threads/plan.ts). The
// core drafts a plan when a line holds several separable pieces or the work
// needs steps; this file runs it. A step whose dependencies are done becomes
// a piece of the thread's work (a work item linked to the step), started on a
// fresh worker in the thread's own folder and worktrees, with the results of
// the steps it depends on in its ask. The step then stands as its piece
// does. Nothing is split into threads of its own (threads/plans.service.ts
// does that for a plan a session drafted, and leaves the core's alone).
//
// The plan and its steps in the database are the whole of its state: every
// pass reads them afresh, so a pass after a restart carries on where the last
// left off (the stalled check makes one, stalled.job.ts).

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

const asStep = (row: PlanStepRow): Step => ({
  key: row.key,
  title: row.title,
  state: row.state,
  dependsOn: (row.dependsOn as string[] | null) ?? [],
  result: row.result,
});

const reposOfStep = (row: PlanStepRow): string[] | null =>
  Array.isArray(row.repos) ? (row.repos as string[]) : null;

// One pass at a time for each thread, so a step is never given two pieces.
// Held in this process: one server runs a thread's plan.
const passes = new Map<number, Promise<unknown>>();
function inPass<T>(threadId: number, work: () => Promise<T>): Promise<T> {
  const next = (passes.get(threadId) ?? Promise.resolve()).then(work, work);
  passes.set(threadId, next);
  void next
    .catch(() => undefined)
    .finally(() => {
      if (passes.get(threadId) === next) passes.delete(threadId);
    });
  return next;
}

/** The pieces of a thread's work that do steps of a plan, by step. */
async function piecesByStep(threadId: number): Promise<Map<number, WorkItemRow[]>> {
  const by = new Map<number, WorkItemRow[]>();
  for (const item of await workItemService.findForThread(threadId)) {
    if (item.planStep_id === null) continue;
    by.set(item.planStep_id, [...(by.get(item.planStep_id) ?? []), item]);
  }
  return by;
}

/** Make every step stand as its piece does. A step that was dropped stays dropped. */
async function follow(
  rows: PlanStepRow[],
  pieces: Map<number, WorkItemRow[]>,
  actor: Actor,
): Promise<void> {
  for (const row of rows) {
    if (row.state === 'cancelled') continue;
    const piece = pieceOf(pieces.get(row.id) ?? []);
    if (!piece) continue;
    const state = stepStateOf(piece.state);
    const packet =
      state === 'done' && piece.packet_id !== null
        ? await resultPacketService.findById(piece.packet_id)
        : undefined;
    // What it came to, for the steps that depend on it and for the checklist;
    // while it is not done, why it stands as it does.
    const result = state === 'done' ? (packet?.summary ?? row.result) : piece.note;
    if (row.state === state && row.result === result) continue;
    await planStepService.update(
      row.id,
      {
        state,
        result,
        startedAt: row.startedAt ?? piece.startedAt,
        finishedAt:
          state === 'done' || state === 'failed' ? (piece.finishedAt ?? new Date()) : null,
      },
      actor,
    );
  }
}

/**
 * One pass over a thread's plan: every step is made to stand as its piece
 * does, each step whose dependencies are done is given a piece of work, and
 * the plan is finished when every step is. Returns the pieces to start.
 */
async function pass(threadId: number): Promise<number[]> {
  const thread = await threadService.findById(threadId);
  if (!thread?.core) return [];
  const plan = await planService.findOpenForThread(threadId);
  if (!plan) return [];
  const actor = await systemActor();
  const before = await planStepService.findForPlan(plan.id);
  const pieces = await piecesByStep(threadId);
  await follow(before, pieces, actor);
  const rows = await planStepService.findForPlan(plan.id);
  const launch: number[] = [];
  // Nothing new starts in a closed thread, or while the operator holds its work.
  const held = [...pieces.values()].flat().some((i) => i.state === 'held');
  if (!thread.closedAt && !held) {
    const byKey = new Map(rows.map((r) => [r.key, r]));
    const ready = readySteps(rows.map((r) => ({ ...asStep(r), row: r }))).filter(
      // A step whose piece is still to start is waiting too, and has its piece.
      (s) => pieceOf(pieces.get(s.row.id) ?? []) === null,
    );
    for (const { row } of ready) {
      const deps = ((row.dependsOn as string[] | null) ?? [])
        .map((k) => byKey.get(k))
        .filter((d): d is PlanStepRow => !!d && d.state === 'done')
        .map((d) => ({ title: d.title, result: d.result }));
      const repos = reposOfStep(row);
      const order = await workService.orderFor(threadId, row.title, stepPrompt(row.ask, deps), {
        ...(repos !== null && repos.length === 0 ? { scratch: true } : {}),
        ...(repos !== null && repos.length > 0 ? { repos } : {}),
      });
      const item = await workService.add(thread, order, null, row.id);
      launch.push(item.id);
    }
  }
  if (launch.length === 0 && allFinished(rows.map(asStep)))
    await planService.update(plan.id, { status: 'done', finishedAt: new Date() }, actor);
  await threadService.announce(threadId);
  return launch;
}

/** Steps as the model gave them, made ready to store: keys, dependencies by key, repos by their names. */
async function drafted(
  thread: ThreadRow,
  drafts: StepDraft[],
  existing: PlanStepRow[],
): Promise<{ steps: (StepDraft & { key: string })[] } | { problem: string }> {
  const from = Math.max(0, ...existing.map((s) => stepNumber(s.key)), existing.length);
  const keyed = drafts.map((d, i) => ({ ...d, key: stepKey(from + i + 1) }));
  const all = [...existing.map((s) => ({ key: s.key, title: s.title })), ...keyed];
  const steps: (StepDraft & { key: string })[] = [];
  for (const d of keyed) {
    const dependsOn: string[] = [];
    for (const name of d.dependsOn) {
      const key = keyNamed(name, all);
      if (key === null)
        return { problem: `The step "${d.title}" depends on "${name}", which is not a step.` };
      if (!dependsOn.includes(key)) dependsOn.push(key);
    }
    const { repos } = await workService.namedRepos(thread, d.repos);
    steps.push({ ...d, dependsOn, repos });
  }
  const problem = planProblem(steps, existing.map(asStep));
  return problem ? { problem } : { steps };
}

async function addSteps(
  planId: number,
  steps: (StepDraft & { key: string })[],
  from: number,
  actor: Actor,
): Promise<void> {
  let position = from;
  for (const s of steps)
    await planStepService.create(
      {
        plan_id: planId,
        key: s.key,
        title: s.title.slice(0, 200),
        ask: s.ask,
        purpose: null,
        model: null,
        dependsOn: s.dependsOn,
        repos: s.repos,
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

/** What came of setting or changing a plan: what is said of it, and the pieces to start. */
export interface PlanDone {
  /** What is added to the core's reply; empty when its own words say it all. */
  said: string[];
  launch: number[];
}

/** What the core changes about a plan that exists. */
export interface PlanChange {
  /** Steps to drop, as the model named them. */
  cancel: string[];
  /** Steps to add. */
  add: StepDraft[];
}

async function amend(thread: ThreadRow, change: PlanChange): Promise<PlanDone> {
  const actor = await systemActor();
  const plan =
    (await planService.findOpenForThread(thread.id)) ??
    (await planService.findLatestForThreads([thread.id])).find((p) => p.status === 'done');
  if (!plan)
    return { said: ['This thread has no plan to change, so nothing was changed.'], launch: [] };
  const rows = await planStepService.findForPlan(plan.id);
  const said: string[] = [];
  let adding: (StepDraft & { key: string })[] = [];
  if (change.add.length > 0) {
    const made = await drafted(thread, change.add, rows);
    if ('problem' in made)
      return { said: [`I did not change the plan: ${made.problem}`], launch: [] };
    adding = made.steps;
  }
  const pieces = await piecesByStep(thread.id);
  for (const name of change.cancel) {
    const key = keyNamed(name, rows);
    const step = rows.find((r) => r.key === key);
    if (!step) {
      said.push(`I found no step "${name}" in the plan to drop.`);
      continue;
    }
    if (step.state === 'done' || step.state === 'cancelled') {
      said.push(`"${step.title}" is already ${step.state}, so it is left as it is.`);
      continue;
    }
    // Dropped first, so the piece being set aside does not make it stand as set aside.
    await planStepService.update(step.id, { state: 'cancelled', finishedAt: new Date() }, actor);
    const piece = pieceOf(pieces.get(step.id) ?? []);
    const live = piece && piece.state !== 'done' && piece.state !== 'set_aside';
    const where = live
      ? keptText(
          (await workService.setAside(piece, 'Set aside: its step was dropped from the plan.'))
            .kept,
        )
      : null;
    said.push(
      `Dropped from the plan: "${step.title}".${live ? (where ? ` It had started; what it did is kept: ${where}.` : ' It had started, and had made nothing yet.') : ''}`,
    );
  }
  if (adding.length > 0) {
    await addSteps(plan.id, adding, rows.length, actor);
    said.push(`Added to the plan: ${adding.map((s) => `"${s.title}"`).join(', ')}.`);
  }
  if (plan.status !== 'running')
    await planService.update(plan.id, { status: 'running', finishedAt: null }, actor);
  return { said, launch: await pass(thread.id) };
}

export const corePlanService = {
  /**
   * Lay out a thread's work as a plan and start it: the steps that depend on
   * nothing become pieces of work at once (the limits and the order of pieces
   * in one repo still apply to when each starts). A thread that already has a
   * plan in hand has the steps added to it.
   */
  set(thread: ThreadRow, drafts: StepDraft[], note: string | null): Promise<PlanDone> {
    return inPass(thread.id, async () => {
      if (await planService.findOpenForThread(thread.id)) {
        const done = await amend(thread, { cancel: [], add: drafts });
        return {
          ...done,
          said: ['This thread already had a plan in hand, so I added to it.', ...done.said],
        };
      }
      const made = await drafted(thread, drafts, []);
      if ('problem' in made)
        return { said: [`I did not start the plan: ${made.problem}`], launch: [] };
      const actor = await systemActor();
      const plan = await planService.create(
        {
          thread_id: thread.id,
          // Drafted by Mycroft's core, not by a session.
          draftedBy_id: null,
          status: 'running',
          note,
          finishedAt: null,
          combined: false,
        },
        actor,
      );
      await addSteps(plan.id, made.steps, 0, actor);
      return { said: [], launch: await pass(thread.id) };
    });
  },

  /** Change a thread's plan: drop steps, add steps. What was done is handed back in words. */
  amend: (thread: ThreadRow, change: PlanChange): Promise<PlanDone> =>
    inPass(thread.id, () => amend(thread, change)),

  /**
   * Look at a thread's plan again: something happened to one of its pieces,
   * or time passed. Steps are made to stand as their pieces do, and the steps
   * now ready are given pieces, which are started.
   */
  async advance(threadId: number): Promise<void> {
    const launch = await inPass(threadId, () => pass(threadId));
    for (const id of launch) void workService.launch(id);
  },

  /** Look again at every plan the core is running (the stalled check, and after a restart). */
  async advanceAll(): Promise<void> {
    for (const plan of await planService.findRunning()) {
      if (plan.draftedBy_id !== null) continue;
      await this.advance(plan.thread_id).catch((error) =>
        console.error('core could not look at a plan again', plan.id, error),
      );
    }
  },

  /**
   * The steps of a thread's plan in hand that have no piece of work yet and
   * are still to be done, with the repos each will touch (null when it does
   * not say). The thread's repos are not at rest, and the thread is not ready
   * to hand over, while any is still to come.
   */
  async pending(threadId: number): Promise<{ id: number; repos: string[] | null }[]> {
    const plan = await planService.findOpenForThread(threadId);
    if (!plan || plan.draftedBy_id !== null) return [];
    const pieces = await piecesByStep(threadId);
    return (await planStepService.findForPlan(plan.id))
      .filter((s) => s.state === 'waiting' && pieceOf(pieces.get(s.id) ?? []) === null)
      .map((s) => ({ id: s.id, repos: reposOfStep(s) }));
  },

  /** The thread's newest plan as the core reads it in the record; null when it has none. */
  async lines(threadId: number): Promise<{ status: string; steps: PlanLine[] } | null> {
    const [plan] = await planService.findLatestForThreads([threadId]);
    if (!plan) return null;
    const pieces = await piecesByStep(threadId);
    return {
      status: plan.status,
      steps: (await planStepService.findForPlan(plan.id)).map((s) => ({
        key: s.key,
        title: s.title,
        state: s.state,
        dependsOn: (s.dependsOn as string[] | null) ?? [],
        repos: reposOfStep(s),
        work: pieceOf(pieces.get(s.id) ?? [])?.id ?? null,
      })),
    };
  },
};

// A piece of work changed how it stands: its step follows, and steps that
// waited on it may start.
workService.onChange((item) => {
  if (item.planStep_id === null) return;
  void corePlanService
    .advance(item.thread_id)
    .catch((error) => console.error('core could not follow a plan step', item.id, error));
});
