import { describe, expect, it } from 'vitest';
import { firstLine, needsFrom } from './handover.js';

describe('needsFrom', () => {
  it('needs nothing when the turn ends on a statement', () => {
    expect(needsFrom({ reply: 'Done. The tests pass.', failed: false })).toEqual({
      needs: 'nothing',
      needsNote: null,
    });
  });

  it('needs an answer when the closing paragraph asks something', () => {
    const result = needsFrom({
      reply: 'I renamed the field.\n\nThe migration is ready. Should I run it against staging?',
      failed: false,
    });
    expect(result).toEqual({ needs: 'question', needsNote: 'Should I run it against staging?' });
  });

  it('keeps a file name with a dot inside the question', () => {
    const reply = 'I read package.json. Should I also read tsconfig.json?';
    expect(needsFrom({ reply, failed: false }).needsNote).toBe('Should I also read tsconfig.json?');
  });

  it('ignores a question that is not in the closing paragraph', () => {
    const reply = 'Why did it fail? The port was taken.\n\nI moved it to 4577 and it starts now.';
    expect(needsFrom({ reply, failed: false }).needs).toBe('nothing');
  });

  it('ignores question marks inside code', () => {
    const reply = 'Fixed the query.\n\n```ts\nconst x = a ? b : c;\n```';
    expect(needsFrom({ reply, failed: false }).needs).toBe('nothing');
  });

  it('reports a failed turn as a failure whatever it said', () => {
    expect(needsFrom({ reply: 'The model answered 500', failed: true })).toEqual({
      needs: 'failure',
      needsNote: 'The model answered 500',
    });
  });

  it('needs nothing from a turn that said nothing', () => {
    expect(needsFrom({ reply: null, failed: false }).needs).toBe('nothing');
  });
});

describe('firstLine', () => {
  it('takes the first line that says something, without its markdown marker', () => {
    expect(firstLine('\n## Summary\nAll done')).toBe('Summary');
    expect(firstLine('- first point\n- second')).toBe('first point');
  });

  it('is null for nothing', () => {
    expect(firstLine('')).toBeNull();
    expect(firstLine(null)).toBeNull();
  });
});
