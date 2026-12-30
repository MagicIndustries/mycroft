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

// The reason on a delivery whose branch holds no work any more (the work was
// taken back out, or the branch was put back to its base): nothing is left to
// deliver, so it is over, and nobody is asked about it.
export const GONE = 'the work was taken back out, so nothing is left to deliver';

/** A delivery nobody is asked about any more: left by the operator, or with nothing left in it. */
export const isLeft = (reason: string | null): boolean => reason === HELD || reason === GONE;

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
  /**
   * Its pull request could not be merged: most often a conflict with work
   * merged before it. `conflict`: nobody tried to merge it; GitHub says the
   * open pull request conflicts with its base branch, and Mycroft has it put
   * right before anyone is asked to merge.
   */
  | { why: 'merge'; detail: string; conflict?: true };

// The reason on a delivery whose open pull request was found to conflict with
// its base branch, while a piece of work brings the branch up to date. It is
// what remembers, with the head it was found at, that the fix was started:
// the same head is never sent to be fixed twice.
export const CONFLICT_FIX =
  'its pull request conflicts with its base branch; being brought up to date';

// PLACEHOLDER, not measured: how much of a failed check's log is handed to
// the one who fixes it. Replace it from how long the telling part of real CI
// failures is.
export const LOG_EXCERPT_CHARS = 6000;

// What marks a line of a CI log as saying what failed.
const FAILS = /(^|[^a-z])(error|errors|failed|failure|fail)([^a-z]|$)|[×✖✗]/i;
// DISPLAY CHOICES, not measured: how many lines before and after such a line
// are kept with it.
const BEFORE = 2;
const AFTER = 8;

/**
 * The part of a failed CI log worth handing to the one who fixes it, within
 * `cap` characters. GitHub's "job, step, time" prefix is taken off each line.
 * A log that fits is given whole. Otherwise the lines that say what failed
 * are kept with a few around each, from the first, and what room is left is
 * filled from the log's end: the end alone is often warnings and a summary,
 * with the failure itself far above (trial thread 49, 2026-12-29).
 */
export function logExcerpt(log: string, cap: number = LOG_EXCERPT_CHARS): string {
  const lines = log
    .split('\n')
    .map((l) => l.replace(/^[^\t]*\t[^\t]*\t(\uFEFF)?\d{4}-\d\d-\d\dT[\d:.]+Z ?/, ''));
  const whole = lines.join('\n').trim();
  if (whole.length <= cap) return whole;
  const keep = new Set<number>();
  let used = 0;
  for (let i = 0; i < lines.length && used < cap / 2; i++) {
    if (!FAILS.test(lines[i] ?? '')) continue;
    for (let j = Math.max(0, i - BEFORE); j <= Math.min(lines.length - 1, i + AFTER); j++)
      if (!keep.has(j)) {
        keep.add(j);
        used += (lines[j] ?? '').length + 1;
      }
  }
  // Each gap is marked with a line of its own, which the room left allows for.
  for (let i = lines.length - 1; i >= 0; i--) {
    if (keep.has(i)) continue;
    const more = (lines[i] ?? '').length + 3;
    if (used + more > cap) break;
    keep.add(i);
    used += more;
  }
  const out: string[] = [];
  let last = -1;
  for (const i of [...keep].sort((a, b) => a - b)) {
    if (last >= 0 && i > last + 1) out.push('…');
    out.push(lines[i] ?? '');
    last = i;
  }
  return out.join('\n').slice(0, cap).trim();
}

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
  /**
   * Whether GitHub says the open pull request can be merged into its base:
   * `unknown` while GitHub is still working it out. Read only for a thread
   * Mycroft's core speaks for, where a conflict is put right by a piece of
   * work; absent everywhere else, and then it decides nothing.
   */
  mergeable?: 'clean' | 'conflict' | 'unknown';
  /** The thread is held by the operator: nothing new is started for it. */
  held?: boolean;
  /** The gate's record so far, null the first time. */
  delivery: {
    stage: DeliveryStage;
    headSha: string | null;
    pushedAt: Date | null;
    reviewSha: string | null;
    review: DeliveryReview | null;
    rounds: number;
    /** Why it stands as it does, when the record says (CONFLICT_FIX is read here). */
    reason?: string | null;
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
  /** The open pull request conflicts with its base branch: the branch is brought up to date. */
  | { do: 'fix_conflict' }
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
  // A pull request that conflicts with its base runs no checks and cannot be
  // merged: waiting on its checks would wait for good. The branch is brought
  // up to date by a piece of work, once for each head it is found at.
  const fixing = d?.reason === CONFLICT_FIX && sameHead;
  if (f.mergeable === 'conflict') {
    if (f.held) return { do: 'nothing', why: 'the thread is held' };
    // A fix was started for this very head and came back with nothing changed.
    if (fixing)
      return {
        do: 'ask_operator',
        why: `pull request #${f.pr.number} still conflicts with its base branch: the work to bring it up to date changed nothing`,
      };
    // A delivery that was over starts its rounds afresh.
    const spent = d?.stage === 'delivered' ? 0 : rounds;
    if (spent >= MAX_ROUNDS)
      return {
        do: 'ask_operator',
        why: `pull request #${f.pr.number} still conflicts with its base branch after ${spent} rounds`,
      };
    return { do: 'fix_conflict' };
  }
  // GitHub has not said yet whether the head a fix came back at still
  // conflicts: looked at again later, and never taken for clean meanwhile.
  if (f.mergeable === 'unknown' && fixing) return { do: 'wait_checks' };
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
    case 'fix_conflict':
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

// The reasons a delivery is recorded as over without its pull request having
// been checked and reviewed. What is said of a repo is read from these and
// from the rest of its record, never from the stage alone: "delivered" once
// stood for "merged" in words that reached the operator, for a repo that was
// only pushed to a remote that is not GitHub and taken as it was (trial
// thread 65, 2026-12-29).
/** The operator took the work as it stood, with the gate not passed. */
export const TAKEN_AS_IS = 'delivered as it is, by the operator';
/** The repo has no remote: the work is committed on this machine and can go no further. */
export const NOWHERE = 'committed locally: the repo has nowhere to be pushed';
/** The start of the reason on a delivery whose branch is in its base branch. */
export const MERGED_INTO = 'merged into ';

/**
 * The start of the reason on a delivery whose pull request was merged and
 * whose branch was then worked on again: the new commits are not in that
 * pull request, and go through the gate in one of their own.
 */
export const MORE_SINCE = 'more work since ';

/**
 * Whether a pull request is the one for what the branch holds now. A merged
 * one is, only when it was merged at this head, or the branch holds nothing
 * its base does not. Work committed on the branch after the merge is in no
 * pull request: taking the merged one for it called a fix "merged into main"
 * that was only on the branch, so nothing opened a pull request for it and
 * "merge it" found nothing to merge (thread 300, 2026-12-30, #649 and
 * `dfdd062b`).
 */
export function holdsHead(
  pr: { state: 'OPEN' | 'CLOSED' | 'MERGED'; head: string | null },
  head: string,
  beyondBase: boolean,
): boolean {
  if (pr.state !== 'MERGED') return true;
  return pr.head === head || !beyondBase;
}

/** Where a repo's remote is, as far as delivering to it goes. */
export type RemoteKind = 'github' | 'elsewhere' | 'none';

/**
 * What kind of remote a worktree's `origin` is. Mycroft's own clone of a repo
 * that has no remote is cloned from the operator's checkout, so its origin is
 * that folder: nothing is ever pushed into a checkout of theirs, and it
 * counts as no remote at all. Any other address, a path to a bare repo
 * included, is somewhere the branch can be pushed.
 */
export function remoteKind(remote: string | null, checkouts: readonly string[] = []): RemoteKind {
  const url = remote?.trim() ?? '';
  if (!url || checkouts.includes(url)) return 'none';
  return /github\.com[:/]/i.test(url) ? 'github' : 'elsewhere';
}

/** What a delivery's record says of where the work is, and nothing more. */
export type Standing = Pick<
  Delivery,
  | 'branch'
  | 'tree'
  | 'base'
  | 'prNumber'
  | 'prUrl'
  | 'checks'
  | 'checkRuns'
  | 'review'
  | 'reviewNotes'
  | 'reason'
> & { pushedAt?: Date | null };

/** Whether the record says the branch is in its base branch. */
export const isMerged = (d: Pick<Delivery, 'reason' | 'review' | 'prNumber'>): boolean =>
  d.reason?.startsWith(MERGED_INTO) === true ||
  // A record from before the reason was written: the gate found its pull
  // request merged, which is the only way one came to be over with no review
  // and no reason.
  (d.reason === null && d.review === null && d.prNumber !== null);

/**
 * Where the work of a delivery that is over stands, exactly: merged; a pull
 * request that is open, with its checks and review as they are; pushed to a
 * remote that is not GitHub; or committed on this machine only. Every
 * sentence code writes about finished work is made from this, so none can
 * say more than the record does.
 */
export function standingLine(d: Standing): string {
  const pr = d.prNumber ? `pull request #${d.prNumber}${d.prUrl ? ` (${d.prUrl})` : ''}` : null;
  if (isMerged(d)) return pr ? `${pr} is merged into ${d.base}` : `merged into ${d.base}`;
  const asIs = d.reason === TAKEN_AS_IS;
  if (pr) {
    const checks =
      d.checks === 'none'
        ? 'no CI on this repo'
        : d.checks === 'passed'
          ? `CI passed (${d.checkRuns?.length ?? 0} checks)`
          : `CI ${d.checks ?? 'not read'}`;
    const concerns = d.reviewNotes?.findings.filter((f) => f.severity !== 'nit').length ?? 0;
    const review =
      d.review === 'passed'
        ? `review passed${concerns > 0 ? ` with ${concerns} concern${concerns === 1 ? '' : 's'}` : ''}`
        : d.review === null
          ? 'not reviewed'
          : `review ${d.review}`;
    return `${pr} into ${d.base} is open, not merged; ${checks}; ${review}${asIs ? '; taken as it is by you' : ''}`;
  }
  if (d.reason === NOWHERE)
    return `committed in ${d.tree} on the branch ${d.branch}; the repo has no remote, so there is nowhere to push it, and nothing is merged`;
  if (d.pushedAt)
    return `pushed to a remote that is not GitHub, on the branch ${d.branch}; no pull request, checks or review, and not merged${asIs ? '; taken as it is by you' : ''}`;
  return `committed in ${d.tree} on the branch ${d.branch} only: not pushed, and not merged${asIs ? '; taken as it is by you' : ''}`;
}

/** The delivered branch in one line: where it stands, exactly (standingLine). */
export function deliveredLine(d: Standing): string {
  return standingLine(d);
}
