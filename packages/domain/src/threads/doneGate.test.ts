import { describe, expect, it } from 'vitest';
import {
  CI_GRACE_MS,
  checkRunState,
  checksState,
  deliveredLine,
  gateApplies,
  type GateFacts,
  MAX_ROUNDS,
  nextStep,
  stageAfter,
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
      prNumber: 7,
      prUrl: pr.url,
      base: 'main',
      checks: 'passed',
      checkRuns: passed,
      review: 'passed',
      reviewNotes: { summary: 'ok', findings: [{ severity: 'concern', issue: 'x' }] },
    });
    expect(line).toBe(
      `pull request #7 into main (${pr.url}); CI passed (1 checks); review passed with 1 concern`,
    );
  });
});
