import { describe, expect, it } from 'vitest';
import { listed } from './listed.js';

const bg = { sessionId: 's', kind: 'background' };

describe('listed', () => {
  it('reads a session that is not listed as gone', () => {
    expect(listed(undefined)).toBe('gone');
  });
  it('reads a background session listed without a process as gone', () => {
    // As seen: an idled-out session stays listed, "blocked", with no pid.
    expect(listed({ ...bg, state: 'blocked' })).toBe('gone');
  });
  it('reads what a running one is doing from its status', () => {
    expect(listed({ ...bg, pid: 1, status: 'busy', state: 'working' })).toBe('busy');
    expect(listed({ ...bg, pid: 1, status: 'idle', state: 'working' })).toBe('idle');
    expect(listed({ ...bg, pid: 1, status: 'waiting' })).toBe('waiting');
    expect(listed({ ...bg, pid: 1, state: 'blocked' })).toBe('waiting');
    // As seen: finished, with a process, status idle and state blocked.
    expect(listed({ ...bg, pid: 1, status: 'idle', state: 'blocked' })).toBe('idle');
  });
  it('does not guess at a running one it cannot read', () => {
    expect(listed({ ...bg, pid: 1 })).toBe('unknown');
  });
});
