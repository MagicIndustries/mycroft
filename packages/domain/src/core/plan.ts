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
