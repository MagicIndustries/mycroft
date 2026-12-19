import { describe, expect, it } from 'vitest';
import { LINGER_MS, shouldHold } from './keepAwake.js';

const now = 1_000_000;

describe('shouldHold', () => {
  it('never holds when the setting is off', () => {
    expect(shouldHold({ on: false, working: 3, lastWorkedAt: now, now })).toBe(false);
  });
  it('holds while a session is working', () => {
    expect(shouldHold({ on: true, working: 1, lastWorkedAt: null, now })).toBe(true);
  });
  it('holds a little after the last one stopped, then lets go', () => {
    expect(shouldHold({ on: true, working: 0, lastWorkedAt: now - 1000, now })).toBe(true);
    expect(shouldHold({ on: true, working: 0, lastWorkedAt: now - LINGER_MS, now })).toBe(false);
  });
  it('does not hold when nothing has worked', () => {
    expect(shouldHold({ on: true, working: 0, lastWorkedAt: null, now })).toBe(false);
  });
});
