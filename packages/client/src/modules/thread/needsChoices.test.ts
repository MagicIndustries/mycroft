import { describe, expect, it } from 'vitest';
import type { NeedsYouItem } from '@app/shared/thread/threadConsole.js';
import { choicesOf, stepKey } from './needsChoices.js';

const base: NeedsYouItem = {
  key: 'x',
  kind: 'held',
  thread_id: 1,
  title: 't',
  reason: 'Waiting for you',
  detail: null,
  since: new Date(0),
  need: null,
  question: null,
  notice_id: null,
};
const need = {
  key: 'd1',
  class: 'waiting' as const,
  session_id: 1,
  title: 's',
  reason: 'r',
  detail: null,
  since: new Date(0),
  parked_id: null,
  approval_id: null,
  access_id: null,
  work_id: null,
  proposal_id: null,
  deploy_id: 1,
};

describe('choicesOf', () => {
  it('numbers allow and deny first for a yes/no', () => {
    expect(choicesOf({ ...base, kind: 'need', need }).map((c) => c.label)).toEqual([
      'Allow',
      'Deny',
    ]);
  });
  it('gives a question its options, then a reply', () => {
    const question = {
      id: 3,
      question: 'q',
      options: [{ label: 'A' }, { label: 'B' }],
      recommended: null,
      blocking: false,
      status: 'open' as const,
      answer: null,
      outcome: null,
    };
    expect(choicesOf({ ...base, kind: 'question', question }).map((c) => c.act)).toEqual([
      { do: 'option', option: 1 },
      { do: 'option', option: 2 },
      { do: 'reply' },
    ]);
  });
  it('lets a notice start a thread or be dismissed', () => {
    expect(
      choicesOf({ ...base, kind: 'notice', thread_id: null, notice_id: 2 }).map((c) => c.act.do),
    ).toEqual(['start', 'dismiss']);
  });
  it('only replies to a held thread', () => {
    expect(choicesOf(base).map((c) => c.act.do)).toEqual(['reply']);
  });
});

describe('stepKey', () => {
  it('moves and stops at the ends', () => {
    expect(stepKey(['a', 'b'], null, 1)).toBe('a');
    expect(stepKey(['a', 'b'], 'a', 1)).toBe('b');
    expect(stepKey(['a', 'b'], 'b', 1)).toBe('b');
    expect(stepKey(['a', 'b'], 'a', -1)).toBe('a');
    expect(stepKey([], 'a', 1)).toBeNull();
  });
});
