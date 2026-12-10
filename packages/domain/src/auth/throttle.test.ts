import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createThrottle } from './throttle.js';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('createThrottle', () => {
  it('allows up to the limit inside the window, then refuses', () => {
    const throttle = createThrottle(3, 60_000);
    for (let i = 0; i < 3; i++) {
      expect(throttle.check('a@b.co')).toBe(true);
      throttle.hit('a@b.co');
    }
    expect(throttle.check('a@b.co')).toBe(false);
    expect(throttle.check('other@b.co')).toBe(true);
  });

  it('hits age out of the window', () => {
    const throttle = createThrottle(2, 60_000);
    throttle.hit('a@b.co');
    throttle.hit('a@b.co');
    expect(throttle.check('a@b.co')).toBe(false);
    vi.advanceTimersByTime(60_001);
    expect(throttle.check('a@b.co')).toBe(true);
  });

  it('clear forgives immediately', () => {
    const throttle = createThrottle(1, 60_000);
    throttle.hit('a@b.co');
    expect(throttle.check('a@b.co')).toBe(false);
    throttle.clear('a@b.co');
    expect(throttle.check('a@b.co')).toBe(true);
  });
});
