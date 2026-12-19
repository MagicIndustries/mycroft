import { describe, expect, it } from 'vitest';
import { instructions, readVerdict } from './splitAnalyzer.js';

describe('the split check', () => {
  it('suggests nothing from an answer that is not well formed', () => {
    expect(readVerdict(undefined, 3)).toEqual({ verdict: 'same' });
    expect(readVerdict({ verdict: 'different', title: '' }, 3)).toEqual({ verdict: 'same' });
    expect(readVerdict({ verdict: 'maybe', title: 'A title' }, 3)).toEqual({ verdict: 'same' });
  });
  it('reads a split, keeping only prompts that exist', () => {
    expect(
      readVerdict(
        {
          verdict: 'different',
          title: 'Test match speed',
          reason: 'A prototype of another part.',
          relation: 'aside',
          carried: [2, 2, 0, 9, 'x'],
        },
        3,
      ),
    ).toEqual({
      verdict: 'different',
      title: 'Test match speed',
      reason: 'A prototype of another part.',
      relation: 'aside',
      carried: [2],
    });
  });
  it('takes a split with no relation given as one the parent waits on', () => {
    const answer = readVerdict({ verdict: 'different', title: 'Side bars', carried: [] }, 1);
    expect(answer).toMatchObject({ verdict: 'different', relation: 'blocking' });
  });
  it('shows the check what the operator did with earlier suggestions', () => {
    const text = instructions([
      {
        thread: 'Data model',
        draft: 'time the matcher',
        suggested: 'new thread Match speed',
        outcome: 'ignored',
      },
    ]);
    expect(text).toContain('in "Data model", typing "time the matcher"');
    expect(text).toContain('the operator sent the line where it was');
    expect(instructions([])).not.toContain('earlier suggestions');
  });
});
