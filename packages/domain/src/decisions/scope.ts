import {
  DECISION_SCOPE,
  type DecisionKind,
  type DecisionScope,
} from '@app/shared/decision/decision.constants.js';

// How far a recorded decision applies. Pure.
//
// The point of scope: something the operator said in one thread, about one
// piece of work, has before now been written down as a rule and applied
// everywhere. So a rule, preference, standing instruction or assumption starts
// out applying only to the thread it was made in, whatever the session that
// recorded it thought, and each step wider is the operator's to take. A
// decision about how a project is built or behaves starts at its project.

const NARROW: DecisionKind[] = ['rule', 'preference', 'instruction', 'assumption', 'conflict'];

/** Where a decision of this kind starts. Without a thread there is nothing narrower than the project. */
export function startingScope(kind: DecisionKind, hasThread: boolean): DecisionScope {
  return NARROW.includes(kind) && hasThread ? 'thread' : 'project';
}

const rank = (scope: DecisionScope) => DECISION_SCOPE.indexOf(scope);

/** The narrower of two scopes. */
export const narrower = (a: DecisionScope, b: DecisionScope): DecisionScope =>
  rank(a) <= rank(b) ? a : b;

/** The next scope out, or null when it already applies everywhere. */
export function wider(scope: DecisionScope): DecisionScope | null {
  return DECISION_SCOPE[rank(scope) + 1] ?? null;
}

export interface Placed {
  scope: DecisionScope;
  thread_id: number | null;
  project_id: number | null;
}

export interface Where {
  thread_id: number | null;
  project_id: number | null;
  /** The session's project and every project above it, nearest first. */
  lineage: number[];
}

/**
 * Whether a decision applies to work being done in a place. `top` gives the
 * top-level project a project sits under (itself when it has no parent): two
 * projects are in the same area when they share one.
 */
export function applies(decision: Placed, where: Where, top: (project: number) => number): boolean {
  // Recorded for no project at all: it was always for everything.
  if (decision.scope === 'always' || (decision.project_id === null && decision.scope !== 'thread'))
    return true;
  if (decision.scope === 'thread')
    return decision.thread_id !== null && decision.thread_id === where.thread_id;
  if (decision.project_id === null || where.project_id === null) return false;
  if (decision.scope === 'project')
    // A project's decisions hold for the projects under it too.
    return where.lineage.includes(decision.project_id);
  return top(decision.project_id) === top(where.project_id);
}

const SAID: Record<DecisionScope, string> = {
  thread: 'only the thread it was made in',
  project: 'its project',
  area: 'every project in the same area',
  always: 'everything',
};
export const scopeWords = (scope: DecisionScope): string => SAID[scope];
