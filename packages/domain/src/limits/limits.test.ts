import { describe, expect, it } from 'vitest';
import { WORK_LIMIT_KIND } from '@app/shared/workLimit/workLimit.constants.js';
import {
  inForce,
  carriedOnTo,
  isHeldByLimit,
  isWaitingForRoom,
  liveInTree,
  splitHeld,
  STARTING_LIMITS,
  startHeld,
} from './limits.js';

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

  it('makes a Claude session wait when every account is past its spill point, with no count of sessions', () => {
    expect(startHeld({}, { working: 40, treeTokens: 0, quota: null })).toBeNull();
    const held = startHeld(
      {},
      {
        working: 0,
        treeTokens: 0,
        quota: 'Emagineer Anthropic 01 is at 83% of its limits, past its spill point of 80%',
      },
    );
    expect(held && 'wait' in held && isWaitingForRoom(held.wait)).toBe(true);
    expect(held && 'wait' in held ? held.wait : '').toContain('spill point of 80%');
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

  it('lets work carry on past its tokens as far as the operator said with /go, then asks again', () => {
    const limits = inForce([row('tokens_per_thread', 1000)]);
    const to = carriedOnTo(1200, 1000);
    expect(to).toBe(2200);
    expect(startHeld(limits, { working: 0, treeTokens: 1500, carriedTo: to })).toBeNull();
    const held = startHeld(limits, { working: 0, treeTokens: 2200, carriedTo: to });
    expect(held && 'ask' in held && isHeldByLimit(held.ask)).toBe(true);
    expect(held && 'ask' in held && held.ask).toMatch(/carry on as far as 2,200/);
  });

  it('knows a hold the operator can lift with /go from any other note', () => {
    const wait = startHeld(inForce([row('sessions_working', 1)]), { working: 2, treeTokens: 0 });
    expect(wait && 'wait' in wait && isHeldByLimit(wait.wait)).toBe(true);
    expect(isHeldByLimit('Waits for "Deploy core" to finish: both touch emagineer-core.')).toBe(
      false,
    );
    expect(isHeldByLimit(null)).toBe(false);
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

  it('counts an open thread still waiting for its first session as one at work', () => {
    const open = (id: number, kind = 'work') => ({ id, closedAt: null, kind });
    const threads = [
      open(1), // the operator's thread, with a live session
      open(2), // split out a moment ago: no session yet
      open(3), // split out a moment ago: no session yet
      { id: 4, closedAt: new Date(), kind: 'work' }, // closed: never gets one
      open(5, 'helper'), // runs inside a session; never has its own
      open(6), // its session ended: not at work
    ];
    const sessions = [
      { thread_id: 1, state: 'working' },
      { thread_id: 6, state: 'ended' },
    ];
    expect(liveInTree(threads, sessions)).toBe(3);
    const limits = inForce([row('sessions_per_thread', 3)]);
    expect(splitHeld(limits, { depth: 0, live: liveInTree(threads, sessions) })).toMatch(
      /3 sessions are already/,
    );
  });
  it('starts with one limit of each kind that is not about a node, each saying what its figure rests on', () => {
    // The limits on a node are recommended from the node itself (node/recommend.ts).
    // Session counts are kept for an operator who wants one, but not made:
    // usage is guarded by the accounts' spill points, and waiting work is
    // handed on fairly (the operator, 2026-12-26).
    const notMade = [
      'node_load_percent',
      'node_memory_free_gb',
      'sessions_per_thread',
      'sessions_working',
    ];
    expect(STARTING_LIMITS.map((l) => l.kind).sort()).toEqual(
      WORK_LIMIT_KIND.filter((kind) => !notMade.includes(kind)).sort(),
    );
    for (const limit of STARTING_LIMITS) {
      expect(limit.amount).toBeGreaterThan(0);
      expect(limit.reason).toMatch(/starting figure/i);
    }
  });
});

describe('limits on the node', () => {
  const node = { name: 'ursa', loadPercent: 80, memoryAvailableMb: 8 * 1024 };
  const facts = { working: 0, treeTokens: 0, node };
  it('holds a start while the node is at or above its load limit', () => {
    const held = startHeld({ node_load_percent: { name: 'Load', amount: 80 } }, facts);
    expect(held && 'wait' in held && held.wait).toContain('ursa is at 80% load');
    expect(startHeld({ node_load_percent: { name: 'Load', amount: 81 } }, facts)).toBeNull();
  });
  it('holds a start while the node has less memory free than asked', () => {
    const held = startHeld({ node_memory_free_gb: { name: 'Memory', amount: 16 } }, facts);
    expect(held && 'wait' in held && held.wait).toContain('8 GB of memory free');
    expect(startHeld({ node_memory_free_gb: { name: 'Memory', amount: 8 } }, facts)).toBeNull();
  });
  it('does not hold on memory that could not be read, or with no node given', () => {
    const limits = { node_memory_free_gb: { name: 'Memory', amount: 16 } };
    expect(startHeld(limits, { ...facts, node: { ...node, memoryAvailableMb: null } })).toBeNull();
    expect(startHeld(limits, { working: 0, treeTokens: 0 })).toBeNull();
  });
  it('takes the higher of two memory floors and the lower of two load ceilings', () => {
    const rows = [
      { name: 'a', kind: 'node_memory_free_gb' as const, amount: 8, status: 'active' },
      { name: 'b', kind: 'node_memory_free_gb' as const, amount: 16, status: 'active' },
      { name: 'c', kind: 'node_load_percent' as const, amount: 90, status: 'active' },
      { name: 'd', kind: 'node_load_percent' as const, amount: 70, status: 'active' },
    ];
    expect(inForce(rows).node_memory_free_gb?.amount).toBe(16);
    expect(inForce(rows).node_load_percent?.amount).toBe(70);
  });
});
