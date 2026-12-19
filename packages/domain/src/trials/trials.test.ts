import { describe, expect, it } from 'vitest';
import { readAnswer } from '../threads/generalLine.js';
import { GENERAL_LINE_CASES } from './generalLineCases.js';
import { mark, summarise } from './trials.js';

const test = (name: string) => {
  const found = GENERAL_LINE_CASES.find((c) => c.name === name);
  if (!found) throw new Error(`no case called ${name}`);
  return found;
};

describe('marking the general line', () => {
  it('passes the right kind, and says what kind it was read as when wrong', () => {
    expect(mark(test('new work'), { kind: 'work' })).toBeNull();
    expect(mark(test('new work'), { kind: 'note' })).toBe('read as note, not work');
  });

  it('compares commands whatever their order, spacing and case', () => {
    const close = test('close several');
    expect(
      mark(close, { kind: 'console', reply: '', lines: ['@6  /done', '@5 /DONE'] }),
    ).toBeNull();
    expect(mark(close, { kind: 'console', reply: '', lines: ['@5 /done'] })).toMatch(
      /^gave @5 \/done, not/,
    );
  });

  it('wants a question’s reply to name what it is about', () => {
    const waiting = test('what is waiting on me');
    expect(
      mark(waiting, {
        kind: 'question',
        reply: '"core: store room settings" and "Fix mirrored LDraw part".',
      }),
    ).toBeNull();
    expect(mark(waiting, { kind: 'question', reply: 'Two threads.' })).toMatch(/does not mention/);
  });

  it('has cases whose expected commands the console itself would accept', () => {
    for (const c of GENERAL_LINE_CASES.filter((c) => c.lines)) {
      const read = readAnswer({ kind: 'console', reply: 'ok', lines: c.lines }, c.input.threads);
      expect(read, c.name).toMatchObject({ kind: 'console', lines: c.lines });
    }
  });

  it('sums a model’s tokens only when every call reported them', () => {
    const row = (model: string, ok: boolean, ms: number, tokensIn: number | null) => ({
      model,
      ok,
      durationMs: ms,
      tokensIn,
      tokensOut: 10,
      costMicros: null,
      error: null,
    });
    expect(
      summarise([row('a', true, 100, 5), row('a', false, 300, 7), row('b', true, 50, null)]),
    ).toEqual([
      {
        model: 'a',
        cases: 2,
        passed: 1,
        failedToAnswer: 0,
        medianMs: 200,
        tokensIn: 12,
        tokensOut: 20,
        costMicros: null,
      },
      {
        model: 'b',
        cases: 1,
        passed: 1,
        failedToAnswer: 0,
        medianMs: 50,
        tokensIn: null,
        tokensOut: 10,
        costMicros: null,
      },
    ]);
  });
});
