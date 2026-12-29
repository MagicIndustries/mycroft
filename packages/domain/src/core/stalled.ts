// Whether a thread Mycroft's core speaks for has stalled: a piece of its work
// is still to start or is recorded as under way, and nothing accounts for it
// standing still. Work that is merely waiting has a reason on record: a
// worker is there doing it, the operator has been asked something, the
// operator held it, or it waits for room. With none of those, nothing is
// going to move it, and the stalled check (stalled.job.ts) does. Finished work
// can stall too: commits in a repo that nothing is delivering
// (undeliveredRepos). Pure: the facts are handed in.

export interface StalledItem {
  id: number;
  state: string;
  /** Whether its worker is still there (false for one not started yet). */
  workerAlive: boolean;
  /** Whether a start of it is in hand right now. */
  starting: boolean;
}

export interface StalledFacts {
  /** Whether the thread is closed: a closed thread's work is over. */
  closed: boolean;
  /** Whether a question waits on the operator in the thread. */
  openQuestion: boolean;
  /** Whether a new worker would be held for room right now (the limits the operator keeps). */
  noRoom: boolean;
  items: StalledItem[];
}

export interface Stalled {
  id: number;
  /** `unstarted`: waiting, with room to start and nothing starting it. `dead`: under way on record with no worker. */
  why: 'unstarted' | 'dead';
}

/**
 * The items of a thread that have stalled, oldest first; empty when none has.
 * A held, finished, set-aside or problem item is never stalled: each stands
 * as it does for a reason the record already gives.
 */
export function stalledItems(facts: StalledFacts): Stalled[] {
  if (facts.closed || facts.openQuestion) return [];
  const out: Stalled[] = [];
  for (const item of facts.items) {
    if (item.starting) continue;
    if (item.state === 'waiting' && !facts.noRoom) out.push({ id: item.id, why: 'unstarted' });
    if (item.state === 'working' && !item.workerAlive) out.push({ id: item.id, why: 'dead' });
  }
  return out;
}

/** One repo a thread changed, as the stalled check reads it. */
export interface StalledRepo {
  repo: string;
  /** It holds finished work that is not delivered as its branch now stands. */
  undelivered: boolean;
  /** The stage of its delivery; null when it has none yet. */
  stage: string | null;
  /** No piece of the thread's work that touches this repo is still to do (delivery.ts, atRest). */
  atRest: boolean;
}

export interface UndeliveredFacts {
  closed: boolean;
  /** The gate is looking at the thread right now. */
  looking: boolean;
  repos: StalledRepo[];
}

// Stages at which something else already holds the work: the delivery watch
// looks again at a branch that waits on CI, and a stuck one waits on the
// operator's answer (or was left as it is by them).
const HELD_ELSEWHERE = new Set(['pushed', 'checks_running', 'stuck']);

/**
 * The repos of a thread whose finished work nobody holds: commits that are
 * not delivered, no piece of work still to do at that repo, and no delivery that is
 * moving or waiting on someone. Every repo the thread changed is looked at,
 * each by itself: one repo's delivery says nothing about another's. The
 * stalled check starts the gate for these and never lets them sit.
 */
export function undeliveredRepos(facts: UndeliveredFacts): string[] {
  if (facts.closed || facts.looking) return [];
  return facts.repos
    .filter((r) => r.atRest && r.undelivered && !(r.stage !== null && HELD_ELSEWHERE.has(r.stage)))
    .map((r) => r.repo);
}

/** Whether the thread has stalled. */
export const isStalled = (facts: StalledFacts): boolean => stalledItems(facts).length > 0;

// How many times a piece of work whose worker ended with nothing to show is
// started again from its order before it is called a problem. The operator's
// rule (2026-12-29): once.
export const RESTARTS_ALLOWED = 1;

/** What is done about a piece of work whose worker is gone: once more from its order, then a problem. */
export const afterDeath = (restarts: number): 'restart' | 'problem' =>
  restarts < RESTARTS_ALLOWED ? 'restart' : 'problem';
