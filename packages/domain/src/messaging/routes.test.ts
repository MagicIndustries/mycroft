import { describe, expect, it } from 'vitest';
import { deliveryFor, ruleFor, shownIn, STARTING_ROUTES, type RouteRule } from './routes.js';

describe('ruleFor', () => {
  it("takes the topic's own rule over the kind's", () => {
    const rules: RouteRule[] = [
      { kind: 'notice', topic: null, showIn: 'thread', wake: 'never', reason: '' },
      { kind: 'notice', topic: 'split', showIn: 'both', wake: 'always', reason: '' },
    ];
    expect(ruleFor(rules, 'notice', 'split').wake).toBe('always');
    expect(ruleFor(rules, 'notice', 'merge').wake).toBe('never');
  });
  it("falls back to Mycroft's starting rule when the operator has none", () => {
    expect(ruleFor([], 'result').wake).toBe('if_asked');
    expect(ruleFor([], 'notice', 'split').wake).toBe('when_working');
  });
  it('has a starting rule for every kind', () => {
    for (const kind of ['progress', 'result', 'question', 'answer', 'notice'] as const)
      expect(STARTING_ROUTES.some((r) => r.kind === kind && r.topic === null)).toBe(true);
  });
});

describe('deliveryFor', () => {
  it('never wakes for a rule that says never', () => {
    expect(deliveryFor({ wake: 'never' }, { working: true, asked: true })).toBe('keep');
  });
  it('wakes for if_asked only when asked, else waits for the turn or the next one', () => {
    expect(deliveryFor({ wake: 'if_asked' }, { working: false, asked: true })).toBe('wake');
    expect(deliveryFor({ wake: 'if_asked' }, { working: true, asked: false })).toBe('turn_end');
    expect(deliveryFor({ wake: 'if_asked' }, { working: false, asked: false })).toBe('keep');
  });
  it('reaches a working session at its turn end, and keeps it for an idle one', () => {
    expect(deliveryFor({ wake: 'when_working' }, { working: true, asked: false })).toBe('turn_end');
    expect(deliveryFor({ wake: 'when_working' }, { working: false, asked: true })).toBe('keep');
  });
});

describe('shownIn', () => {
  it('reads where a message is shown', () => {
    expect(shownIn({ showIn: 'both' })).toEqual({ thread: true, parent: true });
    expect(shownIn({ showIn: 'parent' })).toEqual({ thread: false, parent: true });
  });
});
