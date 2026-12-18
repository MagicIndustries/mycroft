import { describe, expect, it } from 'vitest';
import { addTokens, NO_TOKENS, tokenLine, totalTokens } from './tokenUse.js';

describe('tokenUse', () => {
  const use = { input: 16, cacheWrite: 29_314, cacheRead: 337_777, output: 2_301, calls: 8 };
  it('adds and totals', () => {
    expect(totalTokens(addTokens(use, use))).toBe(2 * totalTokens(use));
    expect(addTokens(NO_TOKENS, use)).toEqual(use);
  });
  it('says it in a line', () => {
    expect(tokenLine(use)).toBe('369k tokens · 91% re-read · 42k per call · 2k written');
    expect(tokenLine(NO_TOKENS)).toBeNull();
    expect(tokenLine({ ...NO_TOKENS, input: 900, output: 100, calls: 1 })).toBe(
      '1k tokens · 100 written',
    );
  });
});
