import { describe, expect, it } from 'vitest';
import { isNews, readRateLimits } from './quota.js';

describe('quota readings', () => {
  it('reads both windows as Claude Code reports them', () => {
    const got = readRateLimits({
      rate_limits: {
        five_hour: { used_percentage: 19, resets_at: 1797649800 },
        seven_day: { used_percentage: 30.6, resets_at: 1797832800 },
      },
    });
    expect(got).toEqual([
      { period: 'five_hour', usedPercent: 19, resetsAt: new Date(1797649800_000) },
      { period: 'seven_day', usedPercent: 31, resetsAt: new Date(1797832800_000) },
    ]);
  });

  it('leaves out a window that is not reported, and reads nothing from an input without limits', () => {
    expect(readRateLimits({ rate_limits: { seven_day: { used_percentage: 4 } } })).toEqual([
      { period: 'seven_day', usedPercent: 4, resetsAt: null },
    ]);
    expect(readRateLimits({ model: 'x' })).toEqual([]);
    expect(readRateLimits({ rate_limits: { five_hour: { used_percentage: 'lots' } } })).toEqual([]);
  });

  it('keeps a reading only when the figure or the reset has changed', () => {
    const at = new Date(1797649800_000);
    const next = { period: 'five_hour' as const, usedPercent: 19, resetsAt: at };
    expect(isNews(undefined, next)).toBe(true);
    expect(isNews({ usedPercent: 19, resetsAt: new Date(at) }, next)).toBe(false);
    expect(isNews({ usedPercent: 18, resetsAt: at }, next)).toBe(true);
    expect(isNews({ usedPercent: 19, resetsAt: new Date(at.getTime() + 1000) }, next)).toBe(true);
  });
});
