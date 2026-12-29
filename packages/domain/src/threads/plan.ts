import type { PlanStepState } from '@app/shared/planStep/planStep.constants.js';
// A plan is a thread's work broken into steps, each with the steps it depends
// on. Mycroft runs it in code: a step starts as a thread of its own once every
// step it depends on is done, and carries their results in its opening
// prompt. The coordinating session is woken only when a step fails, or when
// every step is finished and the parts must be checked against each other.
// Thread 168 (2026-12-20) is why: its coordinating session started a build
// alongside the research it depended on, passed results on by hand, and fell
// behind its own children. Pure: no database, no clock.

export type StepState = PlanStepState;

export interface DraftStep {
  key: string;
  title: string;
  ask: string;
  dependsOn: string[];
}

export interface Step {
  key: string;
  title: string;
  state: StepState;
  dependsOn: string[];
  result: string | null;
}

/**
 * What is wrong with a set of steps, or null when it can run. `existing` are
 * steps already in the plan (an amendment may depend on them; its keys must
 * not repeat theirs).
 */
export function planProblem(drafts: DraftStep[], existing: Step[] = []): string | null {
  if (drafts.length === 0) return 'A plan needs at least one step.';
  const known = new Set(existing.map((s) => s.key));
  const seen = new Set<string>();
  for (const d of drafts) {
    if (!/^[a-z0-9][a-z0-9_-]*$/i.test(d.key))
      return `The step key "${d.key}" must be letters, digits, - or _ (for example "research-styles").`;
    if (known.has(d.key) || seen.has(d.key)) return `Two steps have the key "${d.key}".`;
    seen.add(d.key);
  }
  const all = new Set([...known, ...seen]);
  for (const d of drafts) {
    for (const dep of d.dependsOn) {
      if (dep === d.key) return `The step "${d.key}" depends on itself.`;
      if (!all.has(dep)) return `The step "${d.key}" depends on "${dep}", which is not a step.`;
    }
  }
  const cycle = findCycle([
    ...existing.map((s) => ({ key: s.key, dependsOn: s.dependsOn })),
    ...drafts.map((d) => ({ key: d.key, dependsOn: d.dependsOn })),
  ]);
  return cycle ? `The steps depend on each other in a circle: ${cycle.join(' → ')}.` : null;
}

function findCycle(nodes: { key: string; dependsOn: string[] }[]): string[] | null {
  const deps = new Map(nodes.map((n) => [n.key, n.dependsOn]));
  const state = new Map<string, 'visiting' | 'done'>();
  const path: string[] = [];
  const visit = (key: string): string[] | null => {
    if (state.get(key) === 'done') return null;
    if (state.get(key) === 'visiting') return [...path.slice(path.indexOf(key)), key];
    state.set(key, 'visiting');
    path.push(key);
    for (const dep of deps.get(key) ?? []) {
      const found = visit(dep);
      if (found) return found;
    }
    path.pop();
    state.set(key, 'done');
    return null;
  };
  for (const n of nodes) {
    const found = visit(n.key);
    if (found) return found;
  }
  return null;
}

/** Waiting steps whose every dependency is done: these start now. A cancelled dependency counts as done. */
export function readySteps<S extends Step>(steps: S[]): S[] {
  const byKey = new Map(steps.map((s) => [s.key, s]));
  return steps.filter(
    (s) =>
      s.state === 'waiting' &&
      s.dependsOn.every((k) => {
        const dep = byKey.get(k)?.state;
        return dep === 'done' || dep === 'cancelled';
      }),
  );
}

/** Every step has finished one way or another: done, cancelled, or set aside. A held step has not. */
export function allFinished(steps: Step[]): boolean {
  return (
    steps.length > 0 &&
    steps.every((s) => s.state === 'done' || s.state === 'cancelled' || s.state === 'set_aside')
  );
}

/** Waiting steps that cannot start because something they depend on failed, directly or further back. */
export function blockedByFailure<S extends Step>(steps: S[]): S[] {
  const byKey = new Map(steps.map((s) => [s.key, s]));
  const failedBehind = (s: Step, seen = new Set<string>()): boolean =>
    s.dependsOn.some((k) => {
      if (seen.has(k)) return false;
      seen.add(k);
      const dep = byKey.get(k);
      return !!dep && (dep.state === 'failed' || failedBehind(dep, seen));
    });
  return steps.filter((s) => s.state === 'waiting' && failedBehind(s));
}

/** A step's opening prompt: its ask, then the results of the steps it depends on. */
export function stepPrompt(
  ask: string,
  deps: { title: string; result: string | null; branch?: string | null }[],
): string {
  if (deps.length === 0) return ask;
  return [
    ask,
    '',
    'This step comes after other steps of the same plan. Their results, as they reported them:',
    ...deps.map(
      (d) =>
        `\n### ${d.title}${d.branch ? `\nIts work is on the branch ${d.branch}.` : ''}\n${d.result ?? '(It left no report.)'}`,
    ),
  ].join('\n');
}

const MARK: Record<StepState, string> = {
  waiting: '○',
  started: '◐',
  done: '●',
  failed: '✕',
  cancelled: '–',
  held: '⏸',
  set_aside: '⊘',
};

/** The plan as a short text, for a session: one line a step. */
export function planText(steps: (Step & { threadId?: number | null })[]): string {
  return steps
    .map((s) => {
      const after = s.dependsOn.length > 0 ? ` (after ${s.dependsOn.join(', ')})` : '';
      const thread = s.threadId ? ` · thread ${s.threadId}` : '';
      return `${MARK[s.state]} ${s.key}: ${s.title} — ${s.state}${after}${thread}`;
    })
    .join('\n');
}
