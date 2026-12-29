import { describe, expect, it } from 'vitest';
import {
  answeredByLine,
  answeredInWords,
  ownedOpen,
  readSettled,
  settleableByReply,
  settlePrompt,
  takenToAnswer,
  type QuestionLike,
} from './ownership.js';

const q = (over: Partial<QuestionLike> & { id: number }): QuestionLike => ({
  session_id: 311,
  status: 'open',
  question: `Question ${over.id}?`,
  options: [{ label: 'Yes' }, { label: 'No' }],
  ...over,
});

// Thread 226, 2026-12-28, as it stood: 307 → 309 → 311 → 312 → 313 → 316, each replaced.
const chain = [313, 312, 311, 309, 307];

describe('answeredInWords', () => {
  it('is true for plain options, closing-words cards and reply actions', () => {
    expect(answeredInWords({ options: [{ label: 'a' }] })).toBe(true);
    expect(answeredInWords({ options: [] })).toBe(true);
    expect(answeredInWords({ options: null })).toBe(true);
    expect(answeredInWords({ options: [{ label: 'a', action: { do: 'reply' } }] })).toBe(true);
  });
  it('is false when an option has Mycroft carry something out', () => {
    expect(
      answeredInWords({
        options: [{ label: 'Deliver', action: { do: 'settle_delivery' } }, { label: 'Wait' }],
      }),
    ).toBe(false);
    expect(answeredInWords({ options: [{ label: 'Go', action: { do: 'release_step' } }] })).toBe(
      false,
    );
  });
});

describe('ownedOpen', () => {
  const rows = [
    q({ id: 36, session_id: 311 }),
    q({ id: 37, session_id: 311 }),
    q({ id: 40, session_id: 312 }),
    q({ id: 47, session_id: 313 }),
    q({ id: 35, session_id: 309, status: 'answered' }),
    q({ id: 49, session_id: 316 }),
    q({ id: 50, session_id: null }),
    q({ id: 51, session_id: 313, options: [{ label: 'x', action: { do: 'settle_delivery' } }] }),
  ];
  it("takes the open questions asked anywhere in the session's chain", () => {
    expect(ownedOpen(rows, chain).map((r) => r.id)).toEqual([36, 37, 40, 47]);
  });
  it('leaves out answered ones, other chains, Mycroft’s own and ones Mycroft carries out', () => {
    const ids = ownedOpen(rows, chain).map((r) => r.id);
    expect(ids).not.toContain(35);
    expect(ids).not.toContain(49);
    expect(ids).not.toContain(50);
    expect(ids).not.toContain(51);
  });
  it('after a takeover moved them, the new session alone owns them', () => {
    const moved = rows.map((r) =>
      r.status === 'open' && r.session_id !== null ? { ...r, session_id: 316 } : r,
    );
    expect(ownedOpen(moved, [316]).map((r) => r.id)).toEqual([36, 37, 40, 47, 49]);
  });
});

describe('settleableByReply', () => {
  it('is its own open questions, without the one its reply asks now', () => {
    const rows = [
      q({ id: 1, session_id: 5, question: 'Blue or white?' }),
      q({ id: 2, session_id: 5, question: 'Is the phone ready?', options: [] }),
      q({ id: 3, session_id: 4 }),
    ];
    expect(settleableByReply(rows, 5, 'Is the phone ready?').map((r) => r.id)).toEqual([1]);
    expect(settleableByReply(rows, 5, null).map((r) => r.id)).toEqual([1, 2]);
  });
});

describe('settlePrompt', () => {
  it('numbers the questions and carries the line', () => {
    const { system, prompt } = settlePrompt(
      [q({ id: 36, question: 'Which music?' }), q({ id: 37, question: 'Is your phone ready?' })],
      'use track 2, phone is unlocked',
      'line',
    );
    expect(prompt).toContain('1. Which music?');
    expect(prompt).toContain('2. Is your phone ready?');
    expect(prompt).toContain('<operator_line>\nuse track 2, phone is unlocked\n</operator_line>');
    expect(system).toContain('When unsure, leave the question out.');
  });
  it('asks of a reply whether it settles, not whether it waits', () => {
    const { system, prompt } = settlePrompt([q({ id: 1 })], 'Done: published 0.2.6.', 'reply');
    expect(prompt).toContain('<session_message>');
    expect(system).toContain('still waits on the answer');
  });
});

describe('readSettled', () => {
  const open = [q({ id: 36 }), q({ id: 37 }), q({ id: 40 })];
  it('maps numbers back to questions, with why', () => {
    const got = readSettled({ settled: [{ n: 3, why: 'he typed the password' }, { n: 1 }] }, open);
    expect(got.map((s) => s.q.id)).toEqual([40, 36]);
    expect(got[0]?.why).toBe('he typed the password');
    expect(got[1]?.why).toBe('');
  });
  it('doubt or nonsense settles nothing', () => {
    expect(readSettled(null, open)).toEqual([]);
    expect(readSettled({}, open)).toEqual([]);
    expect(readSettled({ settled: 'all' }, open)).toEqual([]);
    expect(readSettled({ settled: [{ n: 0 }, { n: 4 }, { n: 1.5 }, { n: '2' }] }, open)).toEqual(
      [],
    );
  });
  it('counts a number once', () => {
    expect(readSettled({ settled: [{ n: 2 }, { n: 2 }] }, open).map((s) => s.q.id)).toEqual([37]);
  });
});

describe('what is said', () => {
  it('tells the session which questions the line was taken to answer', () => {
    const text = takenToAnswer([
      q({ id: 36, question: 'Which music?\nAll four are in the menu.' }),
      q({ id: 37, question: 'Is your phone ready?' }),
    ]);
    expect(text).toContain('your 2 open questions');
    expect(text).toContain('question 36 ("Which music?")');
    expect(text).toContain('question 37');
    expect(text).toContain('ask it again');
    expect(takenToAnswer([])).toBe('');
  });
  it('tells the operator what closed', () => {
    expect(answeredByLine([q({ id: 47, question: 'Can I use your phone?' })])).toBe(
      'Taken as your answer to question 47 ("Can I use your phone?"), which is closed.',
    );
    expect(answeredByLine([])).toBe('');
  });
});
