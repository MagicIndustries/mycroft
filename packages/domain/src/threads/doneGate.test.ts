import { describe, expect, it } from 'vitest';
import {
  CI_GRACE_MS,
  checkRunState,
  CONFLICT_FIX,
  checksState,
  deliveredLine,
  isMerged,
  MERGED_INTO,
  NOWHERE,
  remoteKind,
  standingLine,
  TAKEN_AS_IS,
  gateApplies,
  type GateFacts,
  MAX_ROUNDS,
  nextStep,
  stageAfter,
  logExcerpt,
  holdsHead,
} from './doneGate.js';

const now = new Date('2026-12-27T12:00:00Z');
const ago = (ms: number) => new Date(now.getTime() - ms);
const pr = { number: 7, url: 'https://github.com/o/r/pull/7', state: 'OPEN' as const };
const passed = [{ name: 'test', state: 'passed' as const }];

const facts = (over: Partial<GateFacts> = {}): GateFacts => ({
  uncommitted: 0,
  ahead: 2,
  head: 'h2',
  remoteHead: 'h2',
  pr,
  checks: passed,
  delivery: {
    stage: 'checks_running',
    headSha: 'h2',
    pushedAt: ago(60_000),
    reviewSha: null,
    review: null,
    rounds: 0,
  },
  now,
  ...over,
});
const d = (over: Partial<NonNullable<GateFacts['delivery']>>) => ({
  ...(facts().delivery as NonNullable<GateFacts['delivery']>),
  ...over,
});

describe('the done gate', () => {
  it('leaves a branch with no work alone', () => {
    expect(nextStep(facts({ ahead: 0 })).do).toBe('nothing');
  });

  it('sends uncommitted work back to be committed, then asks the operator if it stops again', () => {
    expect(nextStep(facts({ uncommitted: 3, delivery: null })).do).toBe('commit_first');
    const again = nextStep(facts({ uncommitted: 3, delivery: d({ stage: 'built', rounds: 1 }) }));
    expect(again.do).toBe('ask_operator');
  });

  it('pushes what the remote does not have, then opens a pull request', () => {
    expect(nextStep(facts({ remoteHead: null, delivery: null })).do).toBe('push');
    expect(nextStep(facts({ remoteHead: 'h1' })).do).toBe('push');
    expect(nextStep(facts({ pr: null })).do).toBe('open_pr');
  });

  it('waits for CI, gives up waiting for checks that never appear after the grace time', () => {
    expect(nextStep(facts({ checks: [{ name: 'test', state: 'pending' }] })).do).toBe(
      'wait_checks',
    );
    expect(nextStep(facts({ checks: [] })).do).toBe('wait_checks');
    const none = nextStep(facts({ checks: [], delivery: d({ pushedAt: ago(CI_GRACE_MS + 1) }) }));
    expect(none).toEqual({ do: 'review', checks: 'none' });
  });

  it('sends failed checks back once, and asks the operator when the session stops without a fix', () => {
    const failed = [{ name: 'lint', state: 'failed' as const, url: 'u' }];
    expect(nextStep(facts({ checks: failed }))).toEqual({ do: 'fix_checks', failed });
    expect(nextStep(facts({ checks: failed, delivery: d({ stage: 'checks_failed' }) })).do).toBe(
      'ask_operator',
    );
    expect(nextStep(facts({ checks: failed, delivery: d({ rounds: MAX_ROUNDS }) })).do).toBe(
      'ask_operator',
    );
  });

  it('reviews once CI passes, and delivers on a passed review of that commit', () => {
    expect(nextStep(facts())).toEqual({ do: 'review', checks: 'passed' });
    expect(nextStep(facts({ delivery: d({ reviewSha: 'h2', review: 'passed' }) }))).toEqual({
      do: 'delivered',
      how: 'checked',
    });
  });

  it('reviews a new commit again rather than trusting an older review', () => {
    const step = nextStep(facts({ delivery: d({ reviewSha: 'h1', review: 'passed' }) }));
    expect(step.do).toBe('review');
  });

  it('sends a failed review back, and asks the operator when nothing changed after it', () => {
    expect(
      nextStep(facts({ delivery: d({ stage: 'reviewing', reviewSha: 'h2', review: 'failed' }) }))
        .do,
    ).toBe('fix_review');
    expect(
      nextStep(
        facts({ delivery: d({ stage: 'review_failed', reviewSha: 'h2', review: 'failed' }) }),
      ).do,
    ).toBe('ask_operator');
    expect(nextStep(facts({ delivery: d({ reviewSha: 'h2', review: 'unsure' }) })).do).toBe(
      'ask_operator',
    );
  });

  it('takes a merged pull request as delivered, and asks about a closed one', () => {
    expect(nextStep(facts({ pr: { ...pr, state: 'MERGED' } })).do).toBe('delivered');
    expect(nextStep(facts({ pr: { ...pr, state: 'CLOSED' } })).do).toBe('ask_operator');
  });

  it('only gates a branch nothing else carries on', () => {
    expect(gateApplies({ hasDependents: false, parentCarries: false })).toBe(true);
    expect(gateApplies({ hasDependents: true, parentCarries: false })).toBe(false);
    expect(gateApplies({ hasDependents: false, parentCarries: true })).toBe(false);
  });

  it('names the stage each step leaves a delivery at', () => {
    expect(stageAfter({ do: 'push' })).toBe('pushed');
    expect(stageAfter({ do: 'fix_review' })).toBe('review_failed');
    expect(stageAfter({ do: 'nothing', why: '' })).toBeNull();
  });
});

describe('reading checks', () => {
  it('reads check runs and commit statuses', () => {
    expect(checkRunState({ status: 'in_progress', conclusion: null })).toBe('pending');
    expect(checkRunState({ status: 'completed', conclusion: 'success' })).toBe('passed');
    expect(checkRunState({ status: 'completed', conclusion: 'skipped' })).toBe('skipped');
    expect(checkRunState({ status: 'completed', conclusion: 'cancelled' })).toBe('failed');
    expect(checkRunState({ state: 'success' })).toBe('passed');
    expect(checkRunState({ state: 'error' })).toBe('failed');
  });

  it('treats skipped checks as no obstacle', () => {
    expect(checksState([{ name: 'a', state: 'skipped' }, ...passed], null, now)).toBe('passed');
  });
});

describe('the delivered line', () => {
  it('says the pull request, the checks and the review', () => {
    const line = deliveredLine({
      branch: 'mycroft/t7-x',
      tree: '/work/t7/x',
      reason: null,
      prNumber: 7,
      prUrl: pr.url,
      base: 'main',
      checks: 'passed',
      checkRuns: passed,
      review: 'passed',
      reviewNotes: { summary: 'ok', findings: [{ severity: 'concern', issue: 'x' }] },
    });
    expect(line).toBe(
      `pull request #7 (${pr.url}) into main is open, not merged; CI passed (1 checks); review passed with 1 concern`,
    );
  });

  const base = {
    branch: 'mycroft/t7-x',
    tree: '/work/t7/x',
    base: 'main',
    prNumber: null,
    prUrl: null,
    checks: null,
    checkRuns: null,
    review: null,
    reviewNotes: null,
    reason: null,
  } as const;

  it('says merged only when the record says so', () => {
    expect(
      standingLine({ ...base, prNumber: 7, prUrl: pr.url, reason: `${MERGED_INTO}main` }),
    ).toBe(`pull request #7 (${pr.url}) is merged into main`);
    // A record from before the reason was written: found merged by the gate.
    expect(isMerged({ reason: null, review: null, prNumber: 7 })).toBe(true);
    // Taken as it is, pushed elsewhere, or with nowhere to go: never merged.
    expect(isMerged({ reason: TAKEN_AS_IS, review: null, prNumber: null })).toBe(false);
    expect(isMerged({ reason: NOWHERE, review: null, prNumber: null })).toBe(false);
    expect(isMerged({ reason: null, review: 'passed', prNumber: 7 })).toBe(false);
  });

  it('says each other state for what it is', () => {
    expect(standingLine({ ...base, reason: TAKEN_AS_IS, pushedAt: now })).toBe(
      'pushed to a remote that is not GitHub, on the branch mycroft/t7-x; no pull request, checks or review, and not merged; taken as it is by you',
    );
    expect(standingLine({ ...base, reason: NOWHERE })).toBe(
      'committed in /work/t7/x on the branch mycroft/t7-x; the repo has no remote, so there is nowhere to push it, and nothing is merged',
    );
    expect(standingLine({ ...base, reason: TAKEN_AS_IS })).toBe(
      'committed in /work/t7/x on the branch mycroft/t7-x only: not pushed, and not merged; taken as it is by you',
    );
    expect(
      standingLine({
        ...base,
        prNumber: 7,
        review: 'failed',
        checks: 'failed',
        reason: TAKEN_AS_IS,
      }),
    ).toBe(
      'pull request #7 into main is open, not merged; CI failed; review failed; taken as it is by you',
    );
  });
});

describe('remoteKind', () => {
  it('tells GitHub from another remote from none at all', () => {
    expect(remoteKind('git@github.com:o/r.git')).toBe('github');
    expect(remoteKind('https://github.com/o/r')).toBe('github');
    expect(remoteKind('git@gitlab.example.com:o/r.git')).toBe('elsewhere');
    expect(remoteKind(null)).toBe('none');
    expect(remoteKind('')).toBe('none');
  });

  it("counts the operator's own checkout as no remote: nothing is pushed into it", () => {
    expect(remoteKind('/Users/o/dev/notes', ['/Users/o/dev/notes'])).toBe('none');
    // A path that is not a checkout of theirs (a bare repo) can be pushed to.
    expect(remoteKind('/srv/git/notes.git', ['/Users/o/dev/notes'])).toBe('elsewhere');
  });
});

describe('logExcerpt', () => {
  const line = (text: string) => `checks\tRun pnpm test\t2026-12-29T04:22:31.5835571Z ${text}`;

  it('gives a short log whole, without the job, step and time on each line', () => {
    expect(logExcerpt([line('one'), line('two')].join('\n'), 100)).toBe('one\ntwo');
  });

  it('keeps the lines that say what failed when the log is too long for its end to hold them', () => {
    const log = [
      line('starting'),
      line('× format: packages/shared/src/trial/b.test.ts'),
      line('  expected single quotes'),
      ...Array.from({ length: 400 }, (_, i) => line(`a warning about something else, number ${i}`)),
      line('Found 1 error.'),
    ].join('\n');
    const excerpt = logExcerpt(log, 1500);
    expect(excerpt.length).toBeLessThanOrEqual(1500);
    expect(excerpt).toContain('× format: packages/shared/src/trial/b.test.ts');
    expect(excerpt).toContain('expected single quotes');
    expect(excerpt).toContain('Found 1 error.');
    expect(excerpt).toContain('…');
    expect(excerpt).not.toContain('2026-12-29T');
  });
});

// The fault this guards against: a pull request that GitHub marked as
// conflicting ran no checks, and the gate waited on them for good; on the
// core's path nobody noticed until the operator chose to merge (2026-12-29).
describe('an open pull request that conflicts with its base', () => {
  const conflict = (over: Partial<GateFacts> = {}) => facts({ mergeable: 'conflict', ...over });

  it('is sent to be brought up to date, whatever its checks say', () => {
    expect(nextStep(conflict()).do).toBe('fix_conflict');
    expect(nextStep(conflict({ checks: [] })).do).toBe('fix_conflict');
    expect(stageAfter({ do: 'fix_conflict' })).toBe('built');
  });

  it('is found on a delivery that was over, and starts its rounds afresh', () => {
    const over = d({ stage: 'delivered', reviewSha: 'h2', review: 'passed', rounds: MAX_ROUNDS });
    expect(nextStep(conflict({ delivery: over })).do).toBe('fix_conflict');
  });

  it('is not sent twice for the same head: the operator is asked once instead', () => {
    const fixing = d({ stage: 'built', headSha: 'h2', rounds: 1, reason: CONFLICT_FIX });
    const step = nextStep(conflict({ delivery: fixing }));
    expect(step.do).toBe('ask_operator');
    expect(step.do === 'ask_operator' && step.why).toContain('changed nothing');
  });

  it('is sent again when the fix moved the head and it still conflicts, within the rounds', () => {
    // The push of the fix clears the marker and records the new head.
    const pushed = d({ stage: 'pushed', headSha: 'h2', rounds: 1, reason: null });
    expect(nextStep(conflict({ delivery: pushed })).do).toBe('fix_conflict');
    const spent = d({ stage: 'pushed', headSha: 'h2', rounds: MAX_ROUNDS, reason: null });
    const step = nextStep(conflict({ delivery: spent }));
    expect(step.do).toBe('ask_operator');
    expect(step.do === 'ask_operator' && step.why).toContain(`after ${MAX_ROUNDS} rounds`);
  });

  it('pushes a fix that moved the head before anything is asked of GitHub', () => {
    const fixing = d({ stage: 'built', headSha: 'h1', rounds: 1, reason: CONFLICT_FIX });
    expect(nextStep(conflict({ head: 'h2', remoteHead: 'h1', delivery: fixing })).do).toBe('push');
  });

  it('starts nothing while the thread is held', () => {
    expect(nextStep(conflict({ held: true })).do).toBe('nothing');
  });

  it('does not take "GitHub has not said yet" for a conflict', () => {
    expect(nextStep(facts({ mergeable: 'unknown', checks: [] })).do).toBe('wait_checks');
    expect(nextStep(facts({ mergeable: 'unknown' })).do).toBe('review');
  });

  it('waits, and delivers nothing, while GitHub has not said whether a fixed head still conflicts', () => {
    const fixing = d({
      stage: 'built',
      headSha: 'h2',
      rounds: 1,
      reason: CONFLICT_FIX,
      reviewSha: 'h2',
      review: 'passed',
    });
    expect(nextStep(facts({ mergeable: 'unknown', delivery: fixing })).do).toBe('wait_checks');
    // GitHub calls it clean after all: it goes on as it was.
    expect(nextStep(facts({ mergeable: 'clean', delivery: fixing })).do).toBe('delivered');
  });

  it('decides nothing where whether it can merge was not read (a thread with a session)', () => {
    expect(nextStep(facts()).do).toBe('review');
  });

  it('leaves a merged or closed pull request to the rules for those', () => {
    expect(nextStep(conflict({ pr: { ...pr, state: 'MERGED' } })).do).toBe('delivered');
    expect(nextStep(conflict({ pr: { ...pr, state: 'CLOSED' } })).do).toBe('ask_operator');
  });
});

describe('holdsHead', () => {
  const head = 'a'.repeat(40);
  it("takes an open or closed pull request as the branch's", () => {
    expect(holdsHead({ state: 'OPEN', head: 'other' }, head, true)).toBe(true);
    expect(holdsHead({ state: 'CLOSED', head: 'other' }, head, true)).toBe(true);
  });
  it('takes a merged one only for the head it was merged at', () => {
    expect(holdsHead({ state: 'MERGED', head }, head, true)).toBe(true);
    // Thread 300: #649 was merged, then a fix was committed on the same branch.
    expect(holdsHead({ state: 'MERGED', head: 'b'.repeat(40) }, head, true)).toBe(false);
  });
  it('takes a merged one when the branch holds nothing its base does not', () => {
    expect(holdsHead({ state: 'MERGED', head: 'b'.repeat(40) }, head, false)).toBe(true);
  });
});
