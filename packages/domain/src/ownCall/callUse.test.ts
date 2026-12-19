import { describe, expect, it } from 'vitest';
import { readCall } from './callUse.js';

describe('readCall', () => {
  it('reads the answer, the four token counts and the cost, as print mode reports them', () => {
    const read = readCall(
      JSON.stringify({
        structured_output: { title: 'x' },
        total_cost_usd: 0.0001278,
        usage: {
          input_tokens: 2,
          cache_creation_input_tokens: 628,
          cache_read_input_tokens: 0,
          output_tokens: 4,
        },
      }),
    );
    expect(read.answer).toEqual({ title: 'x' });
    expect(read.use).toEqual({
      input: 2,
      cacheWrite: 628,
      cacheRead: 0,
      output: 4,
      costMicros: 128,
    });
    expect(read.counted).toBe(true);
  });
  it('says so when nothing was counted', () => {
    const read = readCall(JSON.stringify({ structured_output: null }));
    expect(read.counted).toBe(false);
    expect(read.use.costMicros).toBeNull();
  });
});
