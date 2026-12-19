import { describe, expect, it } from 'vitest';
import { question, readRuling } from './conflictArbiter.js';

describe("reading the conflict arbiter's answer", () => {
  it('takes a ruling that has an instruction and a reason', () => {
    expect(
      readRuling({ ruling: 'theirs', instruction: ' Keep the new name. ', reason: 'Asked for.' }),
    ).toEqual({ ruling: 'theirs', instruction: 'Keep the new name.', reason: 'Asked for.' });
  });
  it('keeps the reason when it cannot tell', () => {
    expect(
      readRuling({ ruling: 'cannot_tell', instruction: '', reason: 'Both were asked for.' }),
    ).toEqual({ ruling: 'cannot_tell', reason: 'Both were asked for.' });
  });
  it('drops nothing on an answer it cannot read', () => {
    expect(readRuling(null).ruling).toBe('cannot_tell');
    expect(readRuling({ ruling: 'ours', instruction: '', reason: 'x' }).ruling).toBe('cannot_tell');
    expect(readRuling({ ruling: 'left', instruction: 'x', reason: 'x' }).ruling).toBe(
      'cannot_tell',
    );
  });
});

describe('what the conflict arbiter is shown', () => {
  const sideOf = (name: string) => ({
    name,
    summary: null,
    prompts: [`make ${name}`],
    commits: [],
    diff: `+${name}`,
  });
  it('sets out both sides, the question and the decisions', () => {
    const text = question({
      repo: 'relay',
      files: ['a.ts'],
      ours: sideOf('greeting'),
      theirs: sideOf('farewell'),
      question: 'One name for the export.',
      oursDoes: 'Renames it hello.',
      theirsDoes: 'Renames it bye.',
      decisions: ['#4 Exports are verbs'],
    });
    expect(text).toContain('<ours name="greeting">');
    expect(text).toContain('<theirs name="farewell">');
    expect(text).toContain('<operator-prompt n="1">\nmake farewell');
    expect(text).toContain('#4 Exports are verbs');
  });
});
