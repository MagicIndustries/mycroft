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
  dependents,
  keyNamed,
  type PlanChoice,
  type PlanLine,
  pieceOf,
  type StepDraft,
  stepKey,
  stepNumber,
  stepStateOf,
  troubledSteps,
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

const skillsOfStep = (row: PlanStepRow): string[] =>
  Array.isArray(row.skills) ? (row.skills as string[]) : [];

/** A step that failed or was set aside, with what the question about it is asked from. */
export interface StepTrouble {
  thread_id: number;
  step: PlanStepRow;
  /** The piece of work that did it; null when it never had one. */
  piece: WorkItemRow | null;
  /** The steps that cannot be done without it. */
  waiting: PlanStepRow[];
}

// Told when a pass finds a step that failed or was set aside: the plan cannot
// go on by itself, and the operator is asked (core.service.ts registers
// itself, so this file never imports it). Told at every pass that finds one;
// what remembers that it was asked is the question itself.
let troubled: ((trouble: StepTrouble) => void) | null = null;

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
      const skills = skillsOfStep(row);
      const order = await workService.orderFor(threadId, row.title, stepPrompt(row.ask, deps), {
        ...(repos !== null && repos.length === 0 ? { scratch: true } : {}),
        ...(repos !== null && repos.length > 0 ? { repos } : {}),
        ...(skills.length > 0 ? { skills } : {}),
        ...(row.model ? { model: row.model } : {}),
      });
      const item = await workService.add(thread, order, null, row.id);
      launch.push(item.id);
    }
  }
  if (launch.length === 0 && allFinished(rows.map(asStep)))
    await planService.update(plan.id, { status: 'done', finishedAt: new Date() }, actor);
  else if (!thread.closedAt && troubled) {
    // A step that failed or was set aside: the plan would stand still on it
    // and say nothing. The operator is asked, about one step at a time.
    const [step] = troubledSteps(rows.map((r) => ({ ...asStep(r), row: r })));
    if (step)
      troubled({
        thread_id: threadId,
        step: step.row,
        piece: pieceOf(pieces.get(step.row.id) ?? []),
        waiting: dependents(
          step.key,
          rows.map((r) => ({ ...asStep(r), row: r })),
        ).map((d) => d.row),
      });
  }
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
        model: s.model?.slice(0, 64) ?? null,
        dependsOn: s.dependsOn,
        repos: s.repos,
        skills: s.skills && s.skills.length > 0 ? s.skills : null,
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

async function amend(thread: ThreadRow, change: PlanChange, carryOn = true): Promise<PlanDone> {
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
  if (!carryOn) return { said, launch: [] };
  if (plan.status !== 'running')
    await planService.update(plan.id, { status: 'running', finishedAt: null }, actor);
  return { said, launch: await pass(thread.id) };
}

/**
 * Carry out the operator's choice on a step that failed or was set aside.
 * Returns what was done, in words, and the pieces to start.
 */
async function settleStep(
  thread: ThreadRow,
  stepId: number,
  choice: PlanChoice,
): Promise<{ text: string; launch: number[] }> {
  const actor = await systemActor();
  const step = await planStepService.findById(stepId);
  const plan = step ? await planService.findById(step.plan_id) : undefined;
  if (!step || !plan || plan.thread_id !== thread.id)
    return { text: 'That step is no longer in the plan, so nothing was done.', launch: [] };
  const rows = await planStepService.findForPlan(plan.id);
  const pieces = await piecesByStep(thread.id);
  if (choice === 'stop_plan') {
    // Every step not finished is dropped, and any piece of it under way is set aside.
    const open = rows.filter((r) => r.state !== 'done' && r.state !== 'cancelled');
    const done = await amend(thread, { cancel: open.map((r) => r.key), add: [] }, false);
    await planService.update(plan.id, { status: 'stopped', finishedAt: new Date() }, actor);
    await threadService.announce(thread.id);
    const finished = rows.filter((r) => r.state === 'done');
    return {
      text: [
        `I have stopped the plan. ${finished.length > 0 ? `What was finished stays as it is: ${finished.map((r) => `"${r.title}"`).join(', ')}.` : 'None of its steps had finished.'} Nothing more of it is started.`,
        ...done.said,
      ].join('\n'),
      launch: [],
    };
  }
  if (step.state !== 'failed' && step.state !== 'set_aside')
    return {
      text: `"${step.title}" no longer stands as failed or set aside, so nothing was changed.`,
      launch: [],
    };
  if (choice === 'drop_step') {
    const waiting = dependents(step.key, rows.map(asStep));
    const done = await amend(thread, { cancel: [step.key, ...waiting.map((w) => w.key)], add: [] });
    const left = rows.filter(
      (r) =>
        r.key !== step.key &&
        !waiting.some((w) => w.key === r.key) &&
        r.state !== 'done' &&
        r.state !== 'cancelled',
    );
    return {
      text: [
        ...done.said,
        left.length > 0
          ? `The rest of the plan carries on: ${left.map((r) => `"${r.title}"`).join(', ')}.`
          : 'Nothing else of the plan was still to do.',
      ].join('\n'),
      launch: done.launch,
    };
  }
  // Try it again: a fresh piece of work takes the step, with why the last one stopped.
  const piece = pieceOf(pieces.get(step.id) ?? []);
  if (!piece) {
    await planStepService.update(step.id, { state: 'waiting', result: null }, actor);
    return {
      text: `I am trying "${step.title}" again.`,
      launch: await pass(thread.id),
    };
  }
  const { fresh } = await workService.restart(
    thread,
    piece,
    `An earlier attempt at this did not finish${piece.note ? `: ${piece.note}` : '.'} The operator said to try it again. Look at what is already there first, and carry on from it.`,
    undefined,
    'Set aside: tried again at your word.',
  );
  return {
    text: `I am trying "${step.title}" again, as a fresh piece of work that picks up from what the last one left.`,
    launch: [fresh.id],
  };
}

export const corePlanService = {
  /** Be told when a step of a running plan failed or was set aside, so the operator can be asked. */
  onStepTrouble(told: (trouble: StepTrouble) => void): void {
    troubled = told;
  },

  /** Carry out the operator's choice on a step that failed or was set aside. */
  settleStep: (
    thread: ThreadRow,
    stepId: number,
    choice: PlanChoice,
  ): Promise<{ text: string; launch: number[] }> =>
    inPass(thread.id, () => settleStep(thread, stepId, choice)),

  /** Whether a step still stops its plan: it is failed or set aside, and its plan is running. */
  async stillTroubled(stepId: number): Promise<boolean> {
    const step = await planStepService.findById(stepId);
    if (!step || step.state === 'cancelled') return false;
    const plan = await planService.findById(step.plan_id);
    if (plan?.status !== 'running') return false;
    // Read from its piece as it stands now, not from the step's own row: a
    // piece started again a moment ago has not been followed yet.
    const piece = pieceOf((await piecesByStep(plan.thread_id)).get(step.id) ?? []);
    const state = piece ? stepStateOf(piece.state) : step.state;
    return state === 'failed' || state === 'set_aside';
  },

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
