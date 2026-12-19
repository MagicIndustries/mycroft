import { describe, expect, it } from 'vitest';
import { WORK_LIMIT_KIND } from '@app/shared/workLimit/workLimit.constants.js';
import { inForce, isWaitingForRoom, splitHeld, STARTING_LIMITS, startHeld } from './limits.js';

const row = (
  kind: Parameters<typeof inForce>[0][number]['kind'],
  amount: number,
  status = 'active',
) => ({
  name: `${kind} ${amount}`,
  kind,
  amount,
  status,
});

describe('work limits', () => {
  it('applies only active limits, and the tighter of two of a kind', () => {
    const limits = inForce([
      row('sessions_working', 6),
      row('sessions_working', 4),
      row('sessions_working', 1, 'proposed'),
      row('split_depth', 3, 'retired'),
    ]);
    expect(limits.sessions_working).toEqual({ name: 'sessions_working 4', amount: 4 });
    expect(limits.split_depth).toBeUndefined();
  });

  it('limits nothing when no limit is in force', () => {
    expect(startHeld({}, { working: 500, treeTokens: 10 ** 9 })).toBeNull();
  });

  it('makes a new session wait when there is no room, in words that mark it as waiting', () => {
    const limits = inForce([row('sessions_working', 2)]);
    expect(startHeld(limits, { working: 1, treeTokens: 0 })).toBeNull();
    const held = startHeld(limits, { working: 2, treeTokens: 0 });
    expect(held && 'wait' in held && isWaitingForRoom(held.wait)).toBe(true);
  });

  it('asks the operator once the work has used its tokens, before looking at room', () => {
    const limits = inForce([row('tokens_per_thread', 1000), row('sessions_working', 1)]);
    const held = startHeld(limits, { working: 5, treeTokens: 1000 });
    expect(held && 'ask' in held).toBe(true);
    expect(held && 'ask' in held && isWaitingForRoom(held.ask)).toBe(false);
  });

  it('keeps the old rule for splits when no depth is set', () => {
    expect(splitHeld({}, { depth: 0, live: 50 })).toBeNull();
    expect(splitHeld({}, { depth: 1, live: 1 })).toMatch(/does not start more/);
  });

  it('lets session splits start deeper when a depth says so, and stops at it', () => {
    const limits = inForce([row('split_depth', 3)]);
    expect(splitHeld(limits, { depth: 2, live: 1 })).toBeNull();
    expect(splitHeld(limits, { depth: 3, live: 1 })).toMatch(/3 deep/);
  });

  it('puts a split to the operator when enough sessions are at work under the thread', () => {
    const limits = inForce([row('sessions_per_thread', 4)]);
    expect(splitHeld(limits, { depth: 0, live: 3 })).toBeNull();
    expect(splitHeld(limits, { depth: 0, live: 4 })).toMatch(/4 sessions are already/);
  });
  it('starts with one limit of each kind, each saying what its figure rests on', () => {
    expect(STARTING_LIMITS.map((l) => l.kind).sort()).toEqual([...WORK_LIMIT_KIND].sort());
    for (const limit of STARTING_LIMITS) {
      expect(limit.amount).toBeGreaterThan(0);
      expect(limit.reason).toMatch(/starting figure/i);
    }
  });
});
