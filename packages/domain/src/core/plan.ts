import type { PlanStepState } from '@app/shared/planStep/planStep.constants.js';

// A plan run by Mycroft's core, as rules over facts. The plan and its steps
// are the same records every plan uses (plan, plan_step; threads/plan.ts has
// the rules they share: which steps are ready, when all are finished). What
// differs for a thread the core speaks for is here: a step is done by a piece
// of the thread's work (a work item, on a fresh worker, in the thread's own
// folder and worktrees) and never by a thread of its own, and the step stands
// as its piece does. Pure: the rows are handed in. The effects are
// plan.service.ts.

/** A step as the core's model gave it, before it has a key. */
export interface StepDraft {
  title: string;
  /** Everything its worker needs, as for any piece of work. */
  ask: string;
  /** The repos it touches, by name; empty for a step that only reads and writes plain files. */
  repos: string[];
  /** The steps that must be done first, as the model named them ("s1", "2", or a title). */
  dependsOn: string[];
  /** Skills from the library its worker is to read first, by name. */
  skills?: string[];
  /** The model its worker is to run on, when the operator's line asked for one. */
  model?: string;
}

/** The key of the nth step of a plan, numbered from 1: how the core names a step. */
export const stepKey = (n: number): string => `s${n}`;

/** The number a step's key carries; 0 for a key of another shape (a plan made another way). */
export const stepNumber = (key: string): number => {
  const hit = /^s(\d+)$/.exec(key);
  return hit ? Number(hit[1]) : 0;
};

/**
 * The key a name the model used for a step stands for: its key ("s2"), its
 * number ("2", "step 2"), or its title. Null when it answers to no step.
 */
export function keyNamed(
  name: string,
  steps: readonly { key: string; title: string }[],
): string | null {
  const said = name.trim().toLowerCase();
  const number = /^(?:s|step\s*)?#?(\d+)$/.exec(said);
  const key = number ? stepKey(Number(number[1])) : said;
  return (
    steps.find((s) => s.key.toLowerCase() === key)?.key ??
    steps.find((s) => s.title.trim().toLowerCase() === said)?.key ??
    null
  );
}

/** One piece of work that does a step, as far as the step's state asks. */
export interface StepPiece {
  id: number;
  state: string;
}

/**
 * The piece a step stands as: the newest that was not set aside (a piece
 * started again with a change takes the old one's place), else the newest.
 */
export function pieceOf<P extends StepPiece>(pieces: readonly P[]): P | null {
  const newest = [...pieces].sort((a, b) => b.id - a.id);
  return newest.find((p) => p.state !== 'set_aside') ?? newest[0] ?? null;
}

/**
 * How a step stands, from its piece. A piece still to start, or held by the
 * operator, leaves the step waiting; one that stopped on a question for the
 * operator is the step's "needs you"; a problem is the step failed.
 */
export function stepStateOf(piece: string): PlanStepState {
  if (piece === 'working') return 'started';
  if (piece === 'done') return 'done';
  if (piece === 'problem') return 'failed';
  if (piece === 'needs_operator') return 'held';
  if (piece === 'set_aside') return 'set_aside';
  return 'waiting';
}

/** One step as the core reads it in the thread's record. */
export interface PlanLine {
  key: string;
  title: string;
  state: string;
  dependsOn: readonly string[];
  /** The repos it touches; null when it does not say. */
  repos: readonly string[] | null;
  /** The number of the work item doing it, once it has one. */
  work: number | null;
}

/** A step as a line of the record: "- s2 [waiting] Title (after s1; in mycroft) → work item #12". */
export function planLine(s: PlanLine): string {
  const more = [
    ...(s.dependsOn.length > 0 ? [`after ${s.dependsOn.join(', ')}`] : []),
    ...(s.repos === null ? [] : [s.repos.length > 0 ? `in ${s.repos.join(', ')}` : 'scratch']),
  ];
  return `- ${s.key} [${s.state}] ${s.title.replace(/\s+/g, ' ').trim()}${more.length > 0 ? ` (${more.join('; ')})` : ''}${s.work === null ? '' : ` → work item #${s.work}`}`;
}

// ---- A step that failed or was set aside ---------------------------------------

/** One step, as far as the rules about a plan that cannot go on ask. */
export interface TroubleStep {
  key: string;
  title: string;
  state: string;
  dependsOn: readonly string[];
}

/**
 * The steps that stop a running plan from going on by itself: one that
 * failed, or one that was set aside without being dropped from the plan. The
 * plan used to stand still on such a step and say nothing (the steps after it
 * never became ready, and the plan never finished). Oldest first.
 */
export const troubledSteps = <S extends TroubleStep>(steps: readonly S[]): S[] =>
  steps.filter((s) => s.state === 'failed' || s.state === 'set_aside');

/** The steps that cannot be done without this one, directly or further on, that are not finished or dropped. */
export function dependents<S extends TroubleStep>(key: string, steps: readonly S[]): S[] {
  const out: S[] = [];
  const seen = new Set<string>([key]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const s of steps) {
      if (seen.has(s.key) || !s.dependsOn.some((d) => seen.has(d))) continue;
      seen.add(s.key);
      grew = true;
      if (s.state !== 'done' && s.state !== 'cancelled') out.push(s);
    }
  }
  return out;
}

/** The three ways the operator can settle a step that failed or was set aside, in this order. */
export const PLAN_CHOICES = [
  {
    choice: 'retry_step',
    label: 'Try it again',
    detail: 'A fresh piece of work does the step again, from what the last one left.',
  },
  {
    choice: 'drop_step',
    label: 'Drop this step and carry on',
    detail:
      'The step is dropped, with any step that cannot be done without it. Everything else in the plan carries on.',
  },
  {
    choice: 'stop_plan',
    label: 'Stop the plan',
    detail: 'Nothing more of the plan is started. What is finished stays as it is.',
  },
] as const;
export type PlanChoice = (typeof PLAN_CHOICES)[number]['choice'];

const names = (steps: readonly { title: string }[]) => steps.map((s) => `"${s.title}"`).join(', ');

/** What the core's model is told, to tell the operator and put the question in its own words. */
export function planTroubleHappened(
  step: TroubleStep,
  why: string | null,
  waiting: readonly TroubleStep[],
): string {
  return [
    `A step of the thread's plan ${step.state === 'failed' ? 'failed' : 'was set aside'}, and the plan cannot go on by itself. The step: ${step.key}, "${step.title}".`,
    why ? `Why it stands so, as recorded:\n${why}` : 'Nothing is on record about why.',
    waiting.length > 0
      ? `Steps that cannot be done without it: ${names(waiting)}.`
      : 'No other step depends on it.',
    'The operator is asked what to do: try the step again, drop it and carry on with what does not depend on it, or stop the plan.',
  ].join('\n\n');
}

/** The question as code puts it, when the core's model gave none. */
export const planTroubleQuestion = (step: TroubleStep, waiting: readonly TroubleStep[]): string =>
  `The step "${step.title}" of the plan ${step.state === 'failed' ? 'failed' : 'was set aside'}${waiting.length > 0 ? `, and ${names(waiting)} cannot be done without it` : ''}. What do you want done?`;
