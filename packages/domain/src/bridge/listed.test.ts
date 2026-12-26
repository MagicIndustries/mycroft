import { describe, expect, it } from 'vitest';
import { listed, onTurn } from './listed.js';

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

describe('onTurn', () => {
  it('takes busy as a turn under way', () => {
    expect(onTurn({ ...bg, pid: 1, status: 'busy' }, 'working')).toBe(true);
    // The record a moment behind a prompt just taken.
    expect(onTurn({ ...bg, pid: 1, status: 'busy' }, 'idle')).toBe(true);
    expect(onTurn({ ...bg, pid: 1, status: 'idle' }, 'idle')).toBe(false);
    expect(onTurn(undefined, 'working')).toBe(false);
  });
  it('does not take a finished turn kept busy by a background shell as one', () => {
    // As seen 2026-12-27 on thread 194: Stop heard, a shell still running.
    expect(onTurn({ ...bg, pid: 1, status: 'busy', state: 'blocked' }, 'idle')).toBe(false);
    expect(onTurn({ ...bg, pid: 1, status: 'busy', state: 'blocked' }, 'working')).toBe(true);
  });
});
