import type { Delivery } from '@app/shared/delivery/delivery.schemas.js';
import type {
  DeliveryCheckRun,
  DeliveryReview,
  DeliveryReviewNotes,
  DeliveryStage,
} from '@app/shared/delivery/delivery.constants.js';

// The done gate, as rules over facts (the effects are in delivery.service.ts).
// The operator, 2026-12-27, after a batch of six stopped at "committed, not
// pushed": work is done only when it is pushed with a pull request open, its
// CI has passed, and an independent reviewer has checked it against what was
// asked and the operator's rules. Until then it is built, not delivered, and Mycroft
// keeps it moving (the session is told what failed and fixes it) rather than
// coming back to the operator, who is asked only when the work cannot move by itself.

// PLACEHOLDER, not measured: how long after a push CI is given to show any
// check at all before the repo is taken to have none. Replace with the time
// the slowest repo's CI takes to register its first check run.
export const CI_GRACE_MS = 3 * 60_000;

// PLACEHOLDER, not measured: how many times a session is sent back to fix
// failed checks or review findings before the operator is asked. Replace
// once deliveries show how many rounds a fixable failure really takes.
export const MAX_ROUNDS = 3;

// The reason on a delivery the operator said to leave as it is: it is settled
// by them, and not asked about again until something about it changes.
export const HELD = 'held by the operator';

/**
 * Why finished work goes back to be worked on, with what the one who fixes it
 * needs. In a thread with a session the session is told; in a thread
 * Mycroft's core speaks for it becomes a fresh piece of work (core/delivery.ts).
 */
export type SendBack =
  /** Work was left in the worktree and not committed. */
  | { why: 'uncommitted'; files: string[] }
  /** CI failed: the checks that did, and the end of their logs when they could be read. */
  | { why: 'checks'; failed: DeliveryCheckRun[]; log: string | null }
  /** The independent review found things to fix. */
  | { why: 'review'; notes: DeliveryReviewNotes | null }
  /** The operator sent it back, with their notes and the review as it stood. */
  | { why: 'operator'; note: string; notes: DeliveryReviewNotes | null }
  /** Its pull request could not be merged: most often a conflict with work merged before it. */
  | { why: 'merge'; detail: string };

// PLACEHOLDER, not measured: how much of a failed check's log is handed to
// the one who fixes it. Replace it from how long the telling part of real CI
// failures is.
export const LOG_EXCERPT_CHARS = 6000;

/** What the gate knows of one branch when it looks. */
export interface GateFacts {
  /** Files changed and not committed in the worktree. */
  uncommitted: number;
  /** Commits on the branch beyond where it started. */
  ahead: number;
  /** The worktree's HEAD. */
  head: string;
  /** What the remote has for the branch, null when it has none. */
  remoteHead: string | null;
  /** The pull request for the branch, when there is one. */
  pr: { number: number; url: string; state: 'OPEN' | 'CLOSED' | 'MERGED' } | null;
  /** Check runs on HEAD; null when they were not read. */
  checks: DeliveryCheckRun[] | null;
  /** The gate's record so far, null the first time. */
  delivery: {
    stage: DeliveryStage;
    headSha: string | null;
    pushedAt: Date | null;
    reviewSha: string | null;
    review: DeliveryReview | null;
    rounds: number;
  } | null;
  now: Date;
}

export type GateStep =
  | { do: 'nothing'; why: string }
  | { do: 'commit_first' }
  | { do: 'push' }
  | { do: 'open_pr' }
  | { do: 'wait_checks' }
  | { do: 'fix_checks'; failed: DeliveryCheckRun[] }
  | { do: 'review'; checks: 'passed' | 'none' }
  | { do: 'fix_review' }
  | { do: 'ask_operator'; why: string }
  | { do: 'delivered'; how: 'checked' | 'merged' };

/** How the checks on a commit stand. */
export function checksState(
  checks: DeliveryCheckRun[] | null,
  pushedAt: Date | null,
  now: Date,
): 'pending' | 'failed' | 'passed' | 'none' {
  const runs = checks ?? [];
  if (runs.length === 0) {
    const since = pushedAt ? now.getTime() - pushedAt.getTime() : 0;
    return since < CI_GRACE_MS ? 'pending' : 'none';
  }
  if (runs.some((r) => r.state === 'failed')) return 'failed';
  if (runs.some((r) => r.state === 'pending')) return 'pending';
  return 'passed';
}

/** The one thing to do next for a branch. */
export function nextStep(f: GateFacts): GateStep {
  const d = f.delivery;
  if (f.ahead === 0 && f.uncommitted === 0)
    return { do: 'nothing', why: 'the branch holds no work' };
  if (f.pr?.state === 'MERGED') return { do: 'delivered', how: 'merged' };
  const rounds = d?.rounds ?? 0;
  const outOfRounds = rounds >= MAX_ROUNDS;
  if (f.uncommitted > 0) {
    // Told once already and it stopped again with the work still uncommitted.
    if (d?.stage === 'built' && d.headSha === f.head && rounds > 0)
      return { do: 'ask_operator', why: 'the session stopped twice with work not committed' };
    return outOfRounds
      ? { do: 'ask_operator', why: `the work is still not committed after ${rounds} rounds` }
      : { do: 'commit_first' };
  }
  if (f.remoteHead !== f.head) return { do: 'push' };
  if (f.pr === null) return { do: 'open_pr' };
  if (f.pr.state === 'CLOSED')
    return { do: 'ask_operator', why: `pull request #${f.pr.number} was closed without merging` };
  const sameHead = d?.headSha === f.head;
  const checks = checksState(f.checks, sameHead ? (d?.pushedAt ?? null) : null, f.now);
  if (checks === 'pending') return { do: 'wait_checks' };
  if (checks === 'failed') {
    // The session was sent back for these checks and stopped without a new commit.
    if (d?.stage === 'checks_failed' && sameHead)
      return { do: 'ask_operator', why: 'CI still fails and the session stopped without a fix' };
    if (outOfRounds) return { do: 'ask_operator', why: `CI still fails after ${rounds} rounds` };
    return { do: 'fix_checks', failed: (f.checks ?? []).filter((r) => r.state === 'failed') };
  }
  if (d?.reviewSha === f.head && d.review !== null) {
    if (d.review === 'passed') return { do: 'delivered', how: 'checked' };
    if (d.review === 'unsure')
      return { do: 'ask_operator', why: 'the reviewer could not tell whether the work is right' };
    if (d.stage === 'review_failed')
      return {
        do: 'ask_operator',
        why: 'the review found problems and the session stopped without changing anything',
      };
    if (outOfRounds)
      return { do: 'ask_operator', why: `the review still finds problems after ${rounds} rounds` };
    return { do: 'fix_review' };
  }
  return { do: 'review', checks };
}

/**
 * Whether a branch goes through the gate itself. A branch another piece of
 * work carries on does not: a plan step another step depends on (that step
 * builds on its branch), or a split whose waiting thread has a branch of the
 * same repo (that thread takes the work in). Opening a pull request for each
 * would only multiply GitHub and CI traffic.
 */
export function gateApplies(f: { hasDependents: boolean; parentCarries: boolean }): boolean {
  return !f.hasDependents && !f.parentCarries;
}

/** The stage a delivery stands at after a step was taken. */
export function stageAfter(step: GateStep): DeliveryStage | null {
  switch (step.do) {
    case 'commit_first':
      return 'built';
    case 'push':
    case 'open_pr':
      return 'pushed';
    case 'wait_checks':
      return 'checks_running';
    case 'fix_checks':
      return 'checks_failed';
    case 'review':
      return 'reviewing';
    case 'fix_review':
      return 'review_failed';
    case 'ask_operator':
      return 'stuck';
    case 'delivered':
      return 'delivered';
    case 'nothing':
      return null;
  }
}

/** A GitHub check run or commit status, as the API gives it, in the gate's words. */
export function checkRunState(run: {
  status?: string | null;
  conclusion?: string | null;
  state?: string | null;
}): DeliveryCheckRun['state'] {
  // A commit status (the older API) has only `state`.
  if (run.state !== undefined && run.state !== null && run.status === undefined) {
    if (run.state === 'success') return 'passed';
    if (run.state === 'pending') return 'pending';
    return 'failed';
  }
  if (run.status !== 'completed') return 'pending';
  if (run.conclusion === 'success' || run.conclusion === 'neutral') return 'passed';
  if (run.conclusion === 'skipped') return 'skipped';
  return 'failed';
}

/** The delivered branch in one line. */
export function deliveredLine(
  d: Pick<
    Delivery,
    'prNumber' | 'prUrl' | 'base' | 'checks' | 'checkRuns' | 'review' | 'reviewNotes'
  >,
): string {
  const pr = d.prNumber
    ? `pull request #${d.prNumber} into ${d.base} (${d.prUrl})`
    : `into ${d.base}`;
  const checks =
    d.checks === 'none' ? 'no CI on this repo' : `CI passed (${d.checkRuns?.length ?? 0} checks)`;
  if (d.review === null) return `${pr}, merged`;
  // The operator took it as it was, with the review not passed.
  if (d.review !== 'passed')
    return `${pr}; ${checks}; delivered as it is by you (review ${d.review})`;
  const concerns = d.reviewNotes?.findings.filter((f) => f.severity !== 'nit').length ?? 0;
  return `${pr}; ${checks}; review passed${concerns > 0 ? ` with ${concerns} concern${concerns === 1 ? '' : 's'}` : ''}`;
}
